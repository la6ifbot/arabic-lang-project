/**
 * The iPhone app (pages at capacitor://localhost) asks durar.space's /api/subscribe for the Pearl of the
 * Day email (src/lib/emailApi.ts). A browser lets a page read another origin's answer only when the
 * answer names that page's origin, so these name the app, and only the app: other sites stay out.
 */
export const APP_ORIGIN = 'capacitor://localhost';

const fromApp = (req: Request) => req.headers.get('origin') === APP_ORIGIN;

/** Adds the app's permission to a route's answers when the app asked. */
export function withAppCors(handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const res = await handler(req);
    if (!fromApp(req)) return res;
    const headers = new Headers(res.headers);
    headers.set('Access-Control-Allow-Origin', APP_ORIGIN);
    headers.append('Vary', 'Origin');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  };
}

/** The browser's question before the app's POST (JSON with a sign-in token): yes for the app only. */
export async function appPreflight(req: Request): Promise<Response> {
  if (!fromApp(req)) return new Response(null, { status: 403, headers: { Vary: 'Origin' } });
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': APP_ORIGIN,
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    },
  });
}
