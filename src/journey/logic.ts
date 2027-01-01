// The rules of the iPhone app's journey (the owner, 1 Jan 2027: two users found no aim and nothing that keeps
// them coming back). Everything is worked out from the progress Durar already keeps (shared/mastery.ts), so
// Undo, signing in and another phone agree by themselves. No React and no storage here: tests/unit/journey.test.ts.
import type { Progress } from '../../shared/mastery';

export type PMap = Record<string, Progress>;

export const GOALS = [3, 5, 10] as const;
export const DEFAULT_GOAL = 5;
/** Pearls at which the app stops for a moment; the last word and a finished sea do too. */
export const STEPS = [10, 50, 100, 250];

/** The phone's own calendar day, YYYY-MM-DD. */
export const dayOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** A learned word: “I know it” at least once, and not sent back to “still learning” since. */
const isLearned = (p: Progress | undefined) => !!p && p.box > 1;

export const learnedIn = (map: PMap, slugs: readonly string[]) => slugs.filter((s) => isLearned(map[s])).length;

/** Words learned or remembered on `day`: each fills one of that day's pearls. */
export const countOn = (map: PMap, day: string) =>
  Object.values(map).filter((p) => isLearned(p) && dayOf(new Date(p.lastReviewedAt)) === day).length;

/** Every day the progress itself still shows (a word keeps only its latest), for a phone with no list of its own. */
export const daysIn = (map: PMap) => Object.values(map).filter(isLearned).map((p) => dayOf(new Date(p.lastReviewedAt)));

/** Days in a row with at least one pearl, up to today; a today still empty doesn't break it. */
export function streak(days: ReadonlySet<string>, today: Date): number {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (!days.has(dayOf(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayOf(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Learned words that are due at `at`. */
export const dueBy = (map: PMap, slugs: readonly string[], at: number) =>
  slugs.filter((s) => isLearned(map[s]) && Date.parse(map[s].dueAt) <= at).length;

/** The last moment of the day `offset` days from `now`. */
export const endOfDay = (now: Date, offset = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset + 1).getTime() - 1;

/** Days to the last pearl at `goal` a day. */
export const daysLeft = (left: number, goal: number) => Math.ceil(left / goal);

export type Milestone = { id: string; kind: 'count'; count: number } | { id: 'all'; kind: 'all' } | { id: string; kind: 'sea'; sea: string };

/** Every milestone this progress has passed, the greatest first. */
export function reached(map: PMap, all: readonly string[], seas: readonly { id: string; slugs: readonly string[] }[]): Milestone[] {
  const n = learnedIn(map, all);
  return [
    ...(all.length && n === all.length ? [{ id: 'all', kind: 'all' } as const] : []),
    ...seas.filter((s) => s.slugs.length && learnedIn(map, s.slugs) === s.slugs.length).map((s) => ({ id: `sea:${s.id}`, kind: 'sea', sea: s.id }) as const),
    ...STEPS.filter((x) => n >= x)
      .reverse()
      .map((count) => ({ id: `n:${count}`, kind: 'count', count }) as const),
  ];
}

/** The one word that differs between two states (a swipe, or its Undo); null when several do (signing in, a reset). */
export function oneChange(prev: PMap, next: PMap): string | null {
  let found: string | null = null;
  for (const s of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    if (prev[s] === next[s]) continue;
    if (found) return null;
    found = s;
  }
  return found;
}

/**
 * What a reminder at `at` can promise: words that are back by then, else the new ones left of that day's goal.
 * Null when there's nothing to say (that day's pearls are all found).
 */
export function waiting(map: PMap, slugs: readonly string[], goal: number, at: Date, now: Date): { kind: 'back' | 'new'; n: number } | null {
  const left = goal - (dayOf(at) === dayOf(now) ? countOn(map, dayOf(now)) : 0);
  if (left <= 0) return null;
  const back = dueBy(map, slugs, at.getTime());
  if (back) return { kind: 'back', n: back };
  const fresh = Math.min(left, slugs.length - learnedIn(map, slugs));
  return fresh > 0 ? { kind: 'new', n: fresh } : null;
}

/** An Arabic count with its noun: [one, two, 3–10, 11–99, round hundreds]. */
export function arCount(n: number, [one, two, few, many, hundred]: readonly [string, string, string, string, string]): string {
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  return `${n} ${r >= 3 && r <= 10 ? few : r >= 11 ? many : hundred}`;
}
export const arPearls = (n: number) => arCount(n, ['لؤلؤة واحدة', 'لؤلؤتان', 'لآلئ', 'لؤلؤة', 'لؤلؤة']);
export const arDays = (n: number) => arCount(n, ['يوم واحد', 'يومان', 'أيام', 'يومًا', 'يوم']);
export const arWords = (n: number) => arCount(n, ['كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة', 'كلمة']);
export const enCount = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
