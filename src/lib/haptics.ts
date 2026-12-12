// The iPhone's Taptic Engine, inside the app only (docs/IOS-APP.md): a light tap when a card turns
// (Next, Previous, by swipe, button or key) and a success tap for “I know it” (the owner, 8 Dec 2026:
// make the app feel built for the iPhone). The website does nothing. The plugin's code loads only in
// the app, after start, so it never adds to the website's first paint.
import { isNativeApp } from './nativeApp';

/** The two fields of the store (src/state/store.ts) the taps follow: next/previous set `turn`, know sets `known`. */
interface Moves {
  turn: object | null;
  known: object | null;
}
interface Store {
  subscribe(listener: (s: Moves, prev: Moves) => void): () => void;
}

let plugin: Promise<typeof import('@capacitor/haptics')> | null = null;
const haptics = () => (plugin ??= import('@capacitor/haptics'));

function tap(kind: 'turn' | 'know') {
  haptics()
    .then(({ Haptics, ImpactStyle, NotificationType }) =>
      kind === 'know' ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: ImpactStyle.Light }),
    )
    .catch(() => {});
}

/** Starts the taps for the store's moves, in the app; returns the unsubscribe. */
export function startHaptics(store: Store, app = isNativeApp()): () => void {
  if (!app) return () => {};
  return store.subscribe((s, prev) => {
    if (s.known && s.known !== prev.known) tap('know');
    else if (s.turn && s.turn !== prev.turn) tap('turn');
  });
}
