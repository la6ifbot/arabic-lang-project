// The iPhone app's journey as the screens see it: the daily goal, the days with a pearl and the milestones
// already shown, kept on the phone (nothing is sent). Loaded after the scene, with src/journey/Journey.tsx.
import { create } from 'zustand';
import { TOPICS, topicSlugs } from '../lib/topics';
import { useProgress } from '../state/progress';
import { countOn, dayOf, daysIn, GOALS, oneChange, reached, type Milestone, type PMap } from './logic';

export const JOURNEY_KEY = 'durar-journey';
/** More than any streak needs; the list never grows past it. */
const KEEP_DAYS = 800;

export const ALL: readonly string[] = topicSlugs(null);
export const SEAS = TOPICS.map((t) => ({ id: t.id, name: t.name, slugs: topicSlugs(t.id) }));

interface JourneyState {
  /** Pearls a day; null until chosen (the start screen). */
  goal: number | null;
  days: string[];
  seen: string[];
  /** A milestone to show now. */
  milestone: Milestone | null;
  /** Goes up each time the day's goal is reached. */
  doneToday: number;
  open: boolean;
}

function read(): Pick<JourneyState, 'goal' | 'days' | 'seen'> {
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  try {
    const v = JSON.parse(localStorage.getItem(JOURNEY_KEY) ?? 'null') as Record<string, unknown> | null;
    const goal = GOALS.find((g) => g === v?.goal) ?? null;
    return { goal, days: strings(v?.days), seen: strings(v?.seen) };
  } catch {
    return { goal: null, days: [], seen: [] };
  }
}

export const useJourney = create<JourneyState>(() => ({ ...read(), milestone: null, doneToday: 0, open: false }));

function keep(next: Partial<JourneyState>) {
  useJourney.setState(next);
  const { goal, days, seen } = useJourney.getState();
  try {
    localStorage.setItem(JOURNEY_KEY, JSON.stringify({ goal, days: days.slice(-KEEP_DAYS), seen }));
  } catch {
    /* storage blocked: lasts this visit */
  }
}

export const setGoal = (goal: number) => keep({ goal });
/** “Reset my progress” and deleting the account: the days and milestones go too; the goal is a setting and stays. */
export const clearJourney = () => keep({ days: [], seen: [], milestone: null });

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Follows one change of the progress. */
function follow(map: PMap, prev: PMap | null) {
  const s = useJourney.getState();
  const today = dayOf(new Date());
  const n = countOn(map, today);
  const swiped = prev && oneChange(prev, map);
  let days = [...new Set([...s.days, ...daysIn(map)])].sort();
  // Undo of the day's only pearl takes the day back; signing out (many words at once) never does.
  if (swiped && !n) days = days.filter((d) => d !== today);
  const fresh = reached(map, ALL, SEAS).filter((m) => !s.seen.includes(m.id));
  const seen = fresh.length ? [...s.seen, ...fresh.map((m) => m.id)] : s.seen;
  if (!same(days, s.days) || seen !== s.seen) keep({ days, seen });
  if (!swiped) return;
  // Only a swipe celebrates: progress arriving from the account, or an update of the app, passes quietly.
  if (fresh.length) useJourney.setState({ milestone: fresh[0] });
  if (s.goal && n === s.goal && countOn(prev, today) === n - 1) useJourney.setState({ doneToday: s.doneToday + 1 });
}

let watching = false;
export function watchJourney() {
  if (watching) return;
  watching = true;
  const p = useProgress.getState();
  if (p.loaded) follow(p.map, null);
  useProgress.subscribe((s, prev) => {
    if (s.loaded && (s.map !== prev.map || !prev.loaded)) follow(s.map, prev.loaded ? prev.map : null);
  });
}
