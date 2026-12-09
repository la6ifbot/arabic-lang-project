import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { routeIllustrations, waitForScene } from './helpers';

/**
 * The Content-Security-Policy in vercel.json (the preview server sends the same headers) is
 * violated nowhere: every page type, the text-only view, the sign-in and subscribe forms with
 * Turnstile, and Share's image download.
 */
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
const rule = (path: string) => vercel.headers.find((h) => new RegExp(`^${h.source}$`).test(path))!.headers;
const siteWide = rule('/');
const csp = siteWide.find((h) => /^Content-Security-Policy(-Report-Only)?$/.test(h.key))!;

async function watchViolations(page: Page) {
  const seen: string[] = [];
  await page.exposeFunction('__cspViolation', (v: string) => seen.push(v));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) =>
      (window as unknown as { __cspViolation(v: string): void }).__cspViolation(`${e.violatedDirective} ${e.blockedURI} on ${location.pathname}`),
    );
  });
  page.on('console', (m) => /Content.Security.Policy/i.test(m.text()) && seen.push(m.text()));
  // A stand-in for Cloudflare's script, served from its real address so the policy still applies.
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', (r) =>
    r.fulfill({ contentType: 'text/javascript', body: 'window.turnstile={render(){return "w"},reset(){},remove(){}};' }),
  );
  await page.addInitScript(() => {
    const w = window as unknown as { __DURAR_TURNSTILE_SITEKEY__: string; __DURAR_MOCK__: boolean };
    w.__DURAR_TURNSTILE_SITEKEY__ = '1x00000000000000000000BB';
    w.__DURAR_MOCK__ = true; // accounts, so the sign-in form exists
  });
  await routeIllustrations(page);
  return seen;
}

test('the policy covers what the checklist asks for', () => {
  const p = csp.value;
  expect(p).toContain("default-src 'self'");
  expect(p).toContain("frame-ancestors 'none'");
  expect(p).toContain("object-src 'none'");
  expect(p).not.toContain("'unsafe-eval'");
  expect(p).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  const keys = siteWide.map((h) => h.key);
  for (const k of ['Strict-Transport-Security', 'Cross-Origin-Opener-Policy', 'X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy']) {
    expect(keys).toContain(k);
  }
});

test('only the iPhone app may frame the app’s check page, and nothing may frame any other page', async ({ request }) => {
  // public/app-check: the app shows Cloudflare's check from durar.space (src/lib/turnstile.ts).
  const check = rule('/app-check').find((h) => h.key === 'Content-Security-Policy')!.value;
  expect(check).toContain('frame-ancestors capacitor://localhost');
  expect(check).toContain("object-src 'none'");
  expect(check).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  expect(rule('/app-check').map((h) => h.key)).not.toContain('X-Frame-Options');
  for (const path of ['/', '/word/durrah', '/privacy', '/api/subscribe', '/app-checker', '/assets/x.js']) {
    const matched = vercel.headers.filter((h) => new RegExp(`^${h.source}$`).test(path));
    const policies = matched.flatMap((h) => h.headers).filter((h) => h.key === 'Content-Security-Policy');
    expect(policies.map((p) => p.value), path).toEqual(path.startsWith('/app-check') ? [check] : [csp.value]);
  }
  expect((await request.get('/app-check')).headers()['content-security-policy']).toBe(check);
  expect((await request.get('/app-check/check.js')).headers()['content-security-policy']).toBe(check);
});

test('the preview server sends the policy', async ({ request }) => {
  const res = await request.get('/');
  expect(res.headers()[csp.key.toLowerCase()]).toBe(csp.value);
});

test('static pages break no rule', async ({ page }) => {
  const seen = await watchViolations(page);
  for (const path of ['/privacy', '/credits', '/library', '/subscribe/confirm?token=nope', '/unsubscribe?token=nope', '/no-such-page']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  // The 404 page's search runs from its own script file.
  await page.getByRole('searchbox').fill('sea');
  await expect(page.locator('.lost-results a').first()).toBeVisible();
  expect(seen).toEqual([]);
});

test('the sea, a word, a topic, Share, the anatomy layer, the text-only view and the forms break no rule', async ({ page }) => {
  test.setTimeout(150_000);
  const seen = await watchViolations(page);
  await page.goto('/sea/water');
  await waitForScene(page);
  await page.goto('/word/nur');
  await waitForScene(page);
  await expect(page.locator('.save-anchor')).toHaveAttribute('data-visible', 'true', { timeout: 30_000 });
  await page.getByTestId('share-button').click();
  await Promise.all([page.waitForEvent('download'), page.getByTestId('share-download').click()]);
  await page.keyboard.press('Escape');
  // The anatomy layer: letters apart, one letter's detail with its four shapes.
  await page.keyboard.press('l');
  await expect(page.getByTestId('anatomy')).toBeVisible();
  await page.getByTestId('anatomy-letter').first().click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('anatomy')).toHaveCount(0);

  await page.getByTestId('mode-toggle').click();
  await expect(page.getByTestId('html-card')).toBeVisible();
  await page.getByTestId('sign-in').click();
  await expect(page.getByTestId('turnstile')).toBeAttached();
  await page.keyboard.press('Escape');

  await page.goto('/');
  await waitForScene(page);
  await page.getByTestId('subscribe-open').click();
  await expect(page.getByTestId('turnstile')).toBeAttached();
  expect(seen).toEqual([]);
});
