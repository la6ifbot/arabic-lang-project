import { lazy, Suspense, useEffect, useReducer, useState } from 'react';
import { useT, useUiDir } from '../lib/uiLang';
import { useProgress } from '../state/progress';
import { useTour } from '../state/tour';
import { countOn, dayOf, DEFAULT_GOAL } from './logic';
import { useJourney, watchJourney } from './state';
import { Welcome } from './Welcome';
import './journey.css';

const JourneyPage = lazy(() => import('./JourneyPage'));
const MilestoneWindow = lazy(() => import('./MilestoneWindow'));

/** How long “Today's pearls are done” stays. */
const DONE_MS = 7000;
/** A milestone waits for the card to sink. */
const SETTLE_MS = 900;

/**
 * The iPhone app's aim and progress (the owner, 1 Jan 2027: users "don't know exactly what's the aim or what to
 * gain"): today's pearls in the top bar, one for each word learned or remembered today. A tap opens the
 * journey. Also the start screen and the milestones, so the first paint carries none of it.
 */
export default function Journey() {
  const t = useT();
  const dir = useUiDir();
  const goal = useJourney((s) => s.goal);
  const open = useJourney((s) => s.open);
  const milestone = useJourney((s) => s.milestone);
  const doneToday = useJourney((s) => s.doneToday);
  const touring = useTour((s) => s.open);
  const n = useProgress((s) => countOn(s.map, dayOf(new Date())));
  const [done, setDone] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  // Someone who already had the app meets the start screen once, when nothing else is open.
  const [welcome] = useState(() => goal === null && !document.body.dataset.modal);

  useEffect(watchJourney, []);

  // A new day while the app slept: the pearls start empty.
  const [, refresh] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  useEffect(() => {
    if (!doneToday) return;
    setDone(true);
    const id = window.setTimeout(() => setDone(false), DONE_MS);
    return () => window.clearTimeout(id);
  }, [doneToday]);

  useEffect(() => {
    setCelebrate(false);
    if (!milestone) return;
    const id = window.setInterval(() => {
      if (document.body.dataset.modal) return;
      window.clearInterval(id);
      setCelebrate(true);
    }, SETTLE_MS);
    return () => window.clearInterval(id);
  }, [milestone]);

  const of = goal ?? DEFAULT_GOAL;
  return (
    <div className="today" data-done={n >= of || undefined}>
      <button
        type="button"
        className="today-pearls"
        aria-haspopup="dialog"
        aria-label={t(`Today’s pearls: ${n} of ${of}. Open my journey`, `لآلئ اليوم: ${n} من ${of}. افتح رحلتي`)}
        onClick={() => useJourney.setState({ open: true })}
        data-testid="today-pearls"
        data-count={n}
      >
        {Array.from({ length: of }, (_, i) => (
          <i key={i} data-on={i < n || undefined} />
        ))}
      </button>
      <p className="today-done" role="status" data-shown={done || undefined} data-testid="today-done" {...dir}>
        {done && t('Today’s pearls are done. See you tomorrow!', 'اكتملت لآلئ اليوم. نراك غدًا!')}
      </p>
      {welcome && goal === null && !touring && <Welcome />}
      <Suspense fallback={null}>
        {open && <JourneyPage onClose={() => useJourney.setState({ open: false })} />}
        {celebrate && milestone && <MilestoneWindow milestone={milestone} onClose={() => useJourney.setState({ milestone: null })} />}
      </Suspense>
    </div>
  );
}
