// The iPhone app's hint that a speaker can be held for a slower voice (the owner, 15 Dec 2026: "there should
// be a little smart hint … that they can hold it for slow speech"). A small bubble over the speaker just
// tapped, at the moments someone is listening: the 2nd normal tap, and once more 10 taps later if they still
// haven't held one. Never again once a speaker has been held. Part of the voice chunk (src/ui/Voice.tsx).
import './slowHint.css';
import { tNow } from './uiLang';

const KEY = 'durar-slow-hint';
/** Which normal taps bring the hint, while no speaker has been held yet. */
export const HINT_AT = [2, 12];
/** How long it stays (ms), unless the screen is touched sooner. */
export const HINT_MS = 4000;

export interface SlowHintState {
  /** Normal (not held) taps on a speaker. */
  taps: number;
  /** A speaker has been held: the trick is known. */
  held: boolean;
}

export function parseSlowHint(raw: string | null): SlowHintState {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<SlowHintState> | null;
    return { taps: Number.isInteger(v?.taps) ? Math.max(0, v!.taps!) : 0, held: v?.held === true };
  } catch {
    return { taps: 0, held: false };
  }
}

/** After a normal tap (counted in `s`): whether to show the hint now. */
export const shouldHint = (s: SlowHintState) => !s.held && HINT_AT.includes(s.taps);

function read(): SlowHintState {
  try {
    return parseSlowHint(localStorage.getItem(KEY));
  } catch {
    return { taps: 0, held: true }; // storage blocked: no hint rather than one on every tap
  }
}
function write(s: SlowHintState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked */
  }
}

/** A speaker was held for the slow voice: the hint is done for good. */
export function noteHeld() {
  hide();
  const s = read();
  if (!s.held) write({ ...s, held: true });
}

let bubble: HTMLElement | null = null;
let timer = 0;

function hide() {
  window.clearTimeout(timer);
  bubble?.remove();
  bubble = null;
  document.removeEventListener('pointerdown', hide, true);
}

/** A normal tap on `button`: counts it, and shows the bubble over it when it's time. */
export function noteTap(button: HTMLElement) {
  const s = read();
  s.taps += 1;
  write(s);
  if (!shouldHint(s)) return;
  hide();
  const r = button.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'slow-hint';
  el.setAttribute('role', 'status');
  el.dataset.testid = 'slow-hint';
  el.dir = 'auto';
  el.textContent = tNow('Hold for a slower voice', 'اضغط مطوّلًا لتسمعه ببطء');
  document.body.append(el);
  // Over the speaker, kept on screen; the little point aims at the speaker's middle.
  const w = el.offsetWidth;
  const x = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), window.innerWidth - w - 12);
  el.style.left = `${x}px`;
  el.style.top = `${r.top - el.offsetHeight - 12}px`;
  el.style.setProperty('--point', `${r.left + r.width / 2 - x}px`);
  bubble = el;
  timer = window.setTimeout(hide, HINT_MS);
  // The next touch anywhere (a hold on the speaker included) takes it away.
  window.setTimeout(() => document.addEventListener('pointerdown', hide, true), 0);
}
