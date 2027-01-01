import { useId } from 'react';
import { useT, useUiDir, useUiLang } from '../lib/uiLang';
import { useProgress } from '../state/progress';
import { chooseTopic } from '../state/topic';
import { Modal } from '../ui/Modal';
import { ReminderToggle } from '../ui/ReminderToggle';
import { arDays, countOn, dayOf, daysLeft, DEFAULT_GOAL, dueBy, enCount, endOfDay, learnedIn, streak } from './logic';
import { ALL, SEAS, setGoal, useJourney } from './state';
import { GoalChoice } from './Welcome';

function Bar({ n, of, label }: { n: number; of: number; label: string }) {
  // A first pearl already shows.
  const width = n ? `max(6px, ${(100 * n) / of}%)` : '0';
  return (
    <div className="journey-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={n}>
      <span style={{ width }} />
    </div>
  );
}

/** “My journey”: the whole sea, today, the days in a row, what comes back, and each sea. */
export default function JourneyPage({ onClose }: { onClose: () => void }) {
  const t = useT();
  const ar = useUiLang((s) => s.lang === 'ar');
  const dir = useUiDir();
  const titleId = useId();
  const map = useProgress((s) => s.map);
  const goal = useJourney((s) => s.goal) ?? DEFAULT_GOAL;
  const days = useJourney((s) => s.days);
  const now = new Date();
  const n = learnedIn(map, ALL);
  const today = countOn(map, dayOf(now));
  const row = streak(new Set(days), now);
  const back = dueBy(map, ALL, endOfDay(now));
  const tomorrow = dueBy(map, ALL, endOfDay(now, 1));
  const left = daysLeft(ALL.length - n, goal);
  const close = t('Close', 'إغلاق');

  return (
    <Modal labelledBy={titleId} onClose={onClose} className="journey-modal" {...dir}>
      <button type="button" className="modal-close" onClick={onClose} aria-label={close} data-autofocus>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <div data-testid="journey">
        <h2 id={titleId} className="modal-title">
          {t('My journey', 'رحلتي')}
        </h2>
        <p className="journey-total" data-testid="journey-total">
          <strong>{n}</strong> {t(`of ${ALL.length} pearls`, `من ${ALL.length} لؤلؤة`)}
        </p>
        <Bar n={n} of={ALL.length} label={t('All pearls', 'كل اللآلئ')} />
        <p className="journey-left">
          {n === ALL.length
            ? t('You have collected the whole sea.', 'جمعت لآلئ البحر كلها.')
            : t(`At ${goal} a day, about ${enCount(left, 'day')} to go`, `بمعدّل ${goal} في اليوم، يبقى نحو ${arDays(left)}`)}
        </p>
        <dl className="journey-stats">
          <div>
            <dd data-testid="journey-today">
              {today}/{goal}
            </dd>
            <dt>{t('today', 'اليوم')}</dt>
          </div>
          <div>
            <dd data-testid="journey-streak">{row}</dd>
            <dt>{t(row === 1 ? 'day in a row' : 'days in a row', 'الأيام المتتالية')}</dt>
          </div>
          <div>
            <dd data-testid="journey-back">{back || tomorrow}</dd>
            <dt>{back ? t('back today', 'تعود اليوم') : t('back tomorrow', 'تعود غدًا')}</dt>
          </div>
        </dl>
        <h3 className="journey-label">{t('The seas', 'البحار')}</h3>
        <ul className="journey-seas">
          {SEAS.map((s) => {
            const have = learnedIn(map, s.slugs);
            const name = ar ? s.name.ar : s.name.en;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    chooseTopic(s.id);
                  }}
                  data-testid={`journey-sea-${s.id}`}
                >
                  <span>{name}</span>
                  <span className="journey-of">{t(`${have} of ${s.slugs.length}`, `${have} من ${s.slugs.length}`)}</span>
                  <Bar n={have} of={s.slugs.length} label={name} />
                </button>
              </li>
            );
          })}
        </ul>
        <h3 className="journey-label">{t('New words a day', 'كلمات جديدة كل يوم')}</h3>
        <GoalChoice value={goal} onPick={setGoal} />
        <div className="journey-reminder">
          <ReminderToggle />
        </div>
      </div>
    </Modal>
  );
}
