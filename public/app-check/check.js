// The quiet “are you a person?” check (Cloudflare Turnstile) for the iPhone app's sign-in forms.
//
// The app's pages live at capacitor://localhost, where Turnstile can't run: it needs an http(s) page on
// one of the site key's hostnames, and Cloudflare's advice for apps is to show a page from your own
// domain. So the app frames this page (https://durar.space/app-check) in its forms; it runs the check
// and hands each token to the app with postMessage (src/lib/turnstile.ts, frameApi). Only the app may
// frame it (vercel.json, frame-ancestors), and it talks only to the origin it was told, if allowed.
(() => {
  const q = new URLSearchParams(location.search);
  const sitekey = q.get('sitekey') || '';
  const parent = q.get('origin') || '';
  // The app, or a local test page.
  const allowed = parent === 'capacitor://localhost' || /^http:\/\/localhost(:\d+)?$/.test(parent);
  if (!sitekey || !allowed || window.parent === window) return;

  const send = (type, extra) => window.parent.postMessage({ durar: 'check', type, ...extra }, parent);
  let id = null;

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== parent || !e.data || e.data.durar !== 'check-reset') return;
    if (id !== null && window.turnstile) window.turnstile.reset(id);
  });

  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.async = true;
  s.onerror = () => send('error');
  s.onload = () => {
    if (!window.turnstile) return send('error');
    id = window.turnstile.render('#check', {
      sitekey,
      appearance: 'interaction-only',
      size: 'flexible',
      'refresh-expired': 'auto',
      callback: (token) => send('token', { token }),
      'expired-callback': () => send('expired'),
      'error-callback': () => {
        send('error');
        return true; // handled: Turnstile retries on its own and doesn't log
      },
      // Shown only when Cloudflare wants a click: the app opens the frame for it.
      'before-interactive-callback': () => send('show'),
      'after-interactive-callback': () => send('hide'),
    });
  };
  document.head.appendChild(s);
})();
