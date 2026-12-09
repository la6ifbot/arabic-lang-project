import { describe, expect, test } from 'vitest';
import { APP_ORIGIN, appPreflight, withAppCors } from '../../server/cors';

// /api/subscribe lets the iPhone app (capacitor://localhost) read its answers, and nothing else.
const req = (method: string, origin?: string) =>
  new Request('https://durar.space/api/subscribe', { method, headers: origin ? { origin } : {} });

describe('the iPhone app may call /api/subscribe (server/cors.ts)', () => {
  test('the browser’s preflight is answered yes for the app, with the sign-in header allowed', async () => {
    const res = await appPreflight(req('OPTIONS', APP_ORIGIN));
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('capacitor://localhost');
    expect(res.headers.get('access-control-allow-methods')).toBe('POST');
    expect(res.headers.get('access-control-allow-headers')).toContain('Authorization');
  });

  test('and no for any other site', async () => {
    for (const origin of ['https://evil.example', 'http://localhost:3000', undefined]) {
      const res = await appPreflight(req('OPTIONS', origin));
      expect(res.status).toBe(403);
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
    }
  });

  test('answers name the app only when the app asked, and are otherwise unchanged', async () => {
    const route = withAppCors(async () => new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const app = await route(req('POST', APP_ORIGIN));
    expect(app.headers.get('access-control-allow-origin')).toBe(APP_ORIGIN);
    expect(app.headers.get('vary')).toContain('Origin');
    expect(app.headers.get('content-type')).toBe('application/json');
    expect(await app.json()).toEqual({ ok: true });
    for (const origin of ['https://evil.example', undefined]) {
      const other = await route(req('POST', origin));
      expect(other.headers.get('access-control-allow-origin')).toBeNull();
      expect(await other.json()).toEqual({ ok: true });
    }
  });
});
