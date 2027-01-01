// Whether the first-card nudge (src/ui/SwipeNudge.tsx, loaded after the sea) has shown on this device.
const KEY = 'durar.nudge.v1';

/** Still to come: the word-tap hint waits for it (one hint at a time, decision 23). Storage blocked: it may show again. */
export function nudgePending(): boolean {
  try {
    return localStorage.getItem(KEY) !== '1';
  } catch {
    return true;
  }
}

export function markNudged() {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* private mode: it may show once more next visit */
  }
}
