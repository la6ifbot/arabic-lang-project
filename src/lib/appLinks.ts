// Links into the iPhone app: durar://word/<slug> opens that word (the owner, 11 Dec 2026: tapping the widget
// opened the app on another card, "should it match it?"). The widget (ios/App/DurarWidget) taps through
// with one; the app scheme is registered in ios/App/App/Info.plist. Whether the app was closed (the link
// that launched it) or open (a link while it runs), the word rises into focus like a shared link's.
import { WORD_BY_SLUG } from './words';

/** The word a durar:// link names, or null. */
export function wordFromAppLink(url: string): string | null {
  const m = /^durar:\/\/word\/([a-z0-9-]+)\/?$/.exec(url.trim());
  return m && WORD_BY_SLUG.has(m[1]) ? m[1] : null;
}

/**
 * Listens for links, in the real app only (Capacitor's App plugin loads there alone, so the website and
 * the tests' stand-in for the app never load it). `open` shows a word (the router's navigate).
 */
export function startAppLinks(open: (path: string) => void) {
  if (window.location.protocol !== 'capacitor:') return;
  const go = (url: string | undefined) => {
    const slug = url ? wordFromAppLink(url) : null;
    if (slug) open(`/word/${slug}`);
  };
  void import('@capacitor/app')
    .then(({ App }) => {
      void App.addListener('appUrlOpen', (e) => go(e.url));
      void App.getLaunchUrl().then((r) => go(r?.url));
    })
    .catch(() => {});
}
