// Inside the iPhone app (Capacitor, docs/IOS-APP.md) rather than a browser. The app serves the site
// from capacitor://localhost, and Capacitor's bridge adds window.Capacitor before the page runs.
// Everything gated on this changes the app only; the website stays as it is.

type CapacitorWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean } };

export function isNativeApp(win: Window = window): boolean {
  return win.location?.protocol === 'capacitor:' || Boolean((win as CapacitorWindow).Capacitor?.isNativePlatform?.());
}

/**
 * The app's page never zooms. In the first TestFlight build (7 Dec 2026) tapping the search box, whose
 * text is under 16px, made iOS zoom the whole page in by 16/15 and leave it zoomed and shifted. The
 * website keeps its viewport: browsers let people zoom.
 */
export function lockAppZoom(doc: Document = document): void {
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (meta && !meta.content.includes('user-scalable')) meta.content += ', maximum-scale=1, user-scalable=no';
}

/** Marks the page as the app (`<html data-app>`), for styles that apply inside the app only. */
export function markApp(doc: Document = document): void {
  doc.documentElement.dataset.app = '';
}
