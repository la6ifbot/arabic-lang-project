// The App Store screenshots (docs/app-store/LISTING.md): the iPhone app's main screens at 1290 × 2796 (Apple's
// 6.9" size, an iPhone 430 × 932 points at 3×), in English and in Arabic, from the built site in Chromium
// as the app (the same stand-in as the tests). A status bar and home indicator are drawn over the page
// and the app's top bar and buttons sit where an iPhone's safe areas put them.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/app-store-shots.mjs [http://localhost:4173]
// Writes app-store-shots/<en|ar>/<n>-<name>.png (git-ignored).
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:4173';
const W = 430;
const H = 932;

/** Where an iPhone's notch and home indicator are, and what the app's styles do with them there. */
const SAFE_AREAS = `
  .safe-probe { padding: 59px 0 34px !important; }
  .topbar { top: 59px !important; }
  .controls { bottom: 46px !important; }
`;

/** A plain iPhone status bar (9:41, full signal and battery) and home indicator, over the page. */
function drawPhoneChrome() {
  const bar = document.createElement('div');
  bar.setAttribute('aria-hidden', 'true');
  bar.style.cssText =
    'position:fixed;top:0;left:0;right:0;height:54px;z-index:99999;display:flex;align-items:center;' +
    'justify-content:space-between;padding:6px 34px 0 50px;box-sizing:border-box;pointer-events:none;' +
    "color:#fff;font:600 17px/1 'Liberation Sans',Arial,sans-serif;letter-spacing:-0.2px";
  bar.innerHTML =
    '<span>9:41</span><span style="display:flex;gap:7px;align-items:center">' +
    '<svg width="18" height="12" viewBox="0 0 18 12" fill="#fff"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>' +
    '<svg width="16" height="12" viewBox="0 0 16 12" fill="#fff"><path d="M8 2.3c2.4 0 4.6.9 6.2 2.5l1.2-1.2A10.4 10.4 0 0 0 8 .6 10.4 10.4 0 0 0 .6 3.6l1.2 1.2A8.8 8.8 0 0 1 8 2.3Zm0 3.3c1.5 0 2.9.6 3.9 1.6l1.2-1.2A7.2 7.2 0 0 0 8 3.9a7.2 7.2 0 0 0-5.1 2.1l1.2 1.2c1-1 2.4-1.6 3.9-1.6Zm0 3.3c.6 0 1.2.2 1.6.7L8 11.2 6.4 9.6c.4-.5 1-.7 1.6-.7Z"/></svg>' +
    '<svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="#fff" stroke-opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2" fill="#fff"/><path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill="#fff" fill-opacity=".4"/></svg>' +
    '</span>';
  const home = document.createElement('div');
  home.setAttribute('aria-hidden', 'true');
  home.style.cssText =
    'position:fixed;left:50%;bottom:8px;width:144px;height:5px;margin-left:-72px;border-radius:3px;' +
    'background:#fff;z-index:99999;pointer-events:none';
  document.body.append(bar, home);
}

const settled = (page) => page.locator('.save-anchor[data-visible="true"]').waitFor({ state: 'attached', timeout: 30_000 });

/** The screens, in the order the store shows them. Each leaves the page ready to photograph. */
const SCREENS = [
  ['card', async (page) => {
    await page.goto(`${BASE}/word/durrah`);
    await settled(page);
  }],
  ['word-links', async (page) => {
    await page.goto(`${BASE}/word/durrah`);
    await settled(page);
    const anchor = page.locator('.save-anchor');
    await page.waitForFunction(() => /ar0\./.test(document.querySelector('.save-anchor')?.dataset.words ?? ''));
    const at = await anchor.evaluate((el) => {
      const hit = el.dataset.words.split(' ').find((w) => w.startsWith('ar0.2@'));
      const [fx, fy] = hit.split('@')[1].split(',').map(Number);
      const [l, t, r, b] = el.dataset.card.split(',').map(Number);
      return { x: l + fx * (r - l), y: t + fy * (b - t) };
    });
    await page.mouse.click(at.x, at.y);
  }],
  ['letters', async (page) => {
    await page.goto(`${BASE}/word/hikmah`);
    await settled(page);
    await page.locator('.save-anchor').getByTestId('anatomy-button').click();
    await page.locator('.anat-panel').waitFor();
    await page.waitForTimeout(3500);
    // One letter chosen, so its four shapes show.
    await page.locator('.anat-row button').nth(1).click();
    await page.waitForTimeout(800);
  }],
  ['calligraphy', async (page) => {
    await page.goto(`${BASE}/word/hikmah`);
    await settled(page);
    await page.locator('.save-anchor').getByTestId('anatomy-button').click();
    await page.getByTestId('word-extras').waitFor();
    await page.waitForTimeout(3000);
    // Ruqʿa, the style of the دُرَر logo.
    await page.locator('.wx-dots button').nth(2).click();
    await page.waitForTimeout(1200);
  }],
  ['words-to-learn', async (page) => {
    await page.goto(`${BASE}/word/ghaws`);
    await settled(page);
    await page.getByTestId('words-button').click();
    await page.getByRole('dialog').waitFor();
  }],
  ['seas', async (page) => {
    await page.goto(`${BASE}/word/najm`);
    await settled(page);
    await page.getByTestId('topic-picker').locator('.topics-button').click();
    await page.getByRole('menu').waitFor();
  }],
  ['sea-introduction', async (page) => {
    await page.goto(`${BASE}/sea/feeling`);
    await page.getByTestId('topic-intro').waitFor({ timeout: 30_000 });
  }],
  ['reminder-and-widget', async (page) => {
    await page.goto(`${BASE}/word/durrah`);
    await settled(page);
    await page.getByTestId('help-button').click();
    await page.getByTestId('widget-tip').waitFor();
    await page.evaluate(() => {
      document.querySelector('[data-testid=widget-tip]').open = true;
      const box = document.querySelector('.help-box');
      box.scrollTop = box.scrollHeight;
    });
  }],
];

const browser = await chromium.launch();
for (const lang of ['en', 'ar']) {
  const dir = `app-store-shots/${lang}`;
  mkdirSync(dir, { recursive: true });
  for (const [i, [name, show]] of SCREENS.entries()) {
    const context = await browser.newContext({
      viewport: { width: W, height: H },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      locale: lang === 'ar' ? 'ar' : 'en-US',
    });
    await context.addInitScript((lang) => {
      Object.assign(window, { Capacitor: { isNativePlatform: () => true }, __DURAR_MOCK__: true });
      for (const [k, v] of Object.entries({
        'durar-help-seen': '1',
        'durar-word-tap': '{"tapped":true,"hinted":true}',
        'durar.nudge.v1': '1',
        'durar-ui-lang': lang,
        'durar-reminder': '{"on":true,"time":"08:00"}',
      }))
        localStorage.setItem(k, v);
    }, lang);
    const page = await context.newPage();
    await page.addInitScript((css) => {
      addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = css;
        document.head.append(s);
      });
    }, SAFE_AREAS);
    await show(page);
    await page.waitForTimeout(1500);
    await page.evaluate(drawPhoneChrome);
    await page.screenshot({ path: `${dir}/${i + 1}-${name}.png` });
    console.log(`${dir}/${i + 1}-${name}.png`);
    await context.close();
  }
}
await browser.close();
