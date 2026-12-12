// When the iPhone app asks for a rating (the owner, 12 Dec 2026, preparing the launch): Apple's own prompt
// (ios/App/App/ReviewPlugin.swift), right after a good moment (a word built in "Build the word", or a word
// swiped up as known), and only from someone who knows the app by now: used on 4 different days or 3 words
// built, and 2 days after the first start. At most once per app version; iOS adds its own limits (three times
// a year, never in TestFlight). Loaded apart, in the app only (src/main.tsx, src/ui/WordExtras.tsx).
const KEY = 'durar-review';

export interface ReviewState {
  /** The first day the app was opened, YYYY-MM-DD (the phone's own date). */
  first: string;
  /** The last few days it was opened. */
  days: string[];
  /** Words built in "Build the word". */
  built: number;
  /** The app version it last asked in. */
  asked?: string;
}

const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** Whether to ask now, in app version `version`, on `today` (YYYY-MM-DD). */
export function shouldAsk(s: ReviewState, today: string, version: string): boolean {
  if (s.asked === version) return false;
  if (daysBetween(s.first, today) < 2) return false;
  return s.days.length >= 4 || s.built >= 3;
}

function read(today: string): ReviewState {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as ReviewState | null;
    if (v && typeof v.first === 'string' && Array.isArray(v.days)) return v;
  } catch {
    /* storage blocked or unreadable: start again */
  }
  return { first: today, days: [], built: 0 };
}
function write(s: ReviewState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked */
  }
}

/** Notes today as a day the app was used (keeps the last 30). */
export function noteOpen(now = new Date()) {
  const today = dayOf(now);
  const s = read(today);
  if (!s.days.includes(today)) s.days = [...s.days, today].slice(-30);
  write(s);
}

const inRealApp = () => typeof window !== 'undefined' && window.location.protocol === 'capacitor:';

/** After a good moment: counts a built word, then asks if it's time. */
export async function goodMoment(kind: 'built' | 'known', now = new Date()) {
  const today = dayOf(now);
  const s = read(today);
  if (kind === 'built') s.built += 1;
  write(s);
  if (!inRealApp()) return;
  try {
    const [{ App }, { registerPlugin }] = await Promise.all([import('@capacitor/app'), import('@capacitor/core')]);
    const { version } = await App.getInfo();
    if (!shouldAsk(s, today, version)) return;
    write({ ...s, asked: version });
    // A moment later, once the card or the shell has settled.
    await new Promise((r) => setTimeout(r, 1200));
    await registerPlugin<{ requestReview(): Promise<void> }>('DurarReview').requestReview();
  } catch {
    /* no prompt this time */
  }
}

/**
 * At the app's start: today counts as a day of use, and a word swiped up as known is a good moment
 * (`onKnown` calls back on each one: src/main.tsx watches the store, so this file stays standalone).
 */
export function startReviewPrompt(onKnown: (then: () => void) => void) {
  noteOpen();
  onKnown(() => void goodMoment('known'));
}
