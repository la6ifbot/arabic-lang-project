import { useId, useState } from 'react';
import { useT, useUiDir, useUiLang } from '../lib/uiLang';
import { Modal } from '../ui/Modal';
import { arDays, daysLeft, DEFAULT_GOAL, enCount, GOALS, learnedIn } from './logic';
import { ALL, setGoal } from './state';
import { useProgress } from '../state/progress';
import './journey.css';

/** Pearls a day: three choices, each with how long the whole sea takes at that pace. */
export function GoalChoice({ value, onPick }: { value: number; onPick: (goal: number) => void }) {
  const t = useT();
  const left = useProgress((s) => ALL.length - learnedIn(s.map, ALL));
  return (
    <div className="journey-goals" role="group" aria-label={t('New words a day', 'كلمات جديدة كل يوم')}>
      {GOALS.map((g) => (
        <button key={g} type="button" className="journey-goal" aria-pressed={g === value} onClick={() => onPick(g)} data-testid={`goal-${g}`}>
          <strong>{g}</strong>
          <span>{t('a day', 'في اليوم')}</span>
          {left > 0 && <small>{t(`all in ${enCount(daysLeft(left, g), 'day')}`, `كلها في ${arDays(daysLeft(left, g))}`)}</small>}
        </button>
      ))}
    </div>
  );
}

/**
 * The start screen: what Durar is for, and a pace to choose. First of all on a first visit, before the
 * walk-through (src/ui/Tour.tsx); once by itself for someone who had the app before it (Journey.tsx).
 */
export function Welcome({ onDone }: { onDone?: () => void }) {
  const t = useT();
  const ar = useUiLang((s) => s.lang === 'ar');
  const dir = useUiDir();
  const titleId = useId();
  const descId = useId();
  const [goal, pick] = useState(DEFAULT_GOAL);
  const begin = () => {
    setGoal(goal);
    onDone?.();
  };
  return (
    <Modal labelledBy={titleId} describedBy={descId} onClose={begin} className="journey-modal" {...dir}>
      <div data-testid="welcome">
        <div className="modal-pearl" aria-hidden="true" />
        <h2 id={titleId} className="modal-title">
          {t('A few words a day', 'كلمات قليلة كل يوم')}
        </h2>
        <p id={descId} className="journey-aim">
          {t(`Learn Arabic one word at a time, and collect all ${ALL.length} pearls of the sea.`, `تعلّم العربية كلمةً كلمة، واجمع لآلئ البحر كلها: ${ALL.length}.`)}
        </p>
        <ol className="journey-how">
          <li>{t('Read a card, and listen to it.', 'اقرأ البطاقة واستمع إليها.')}</li>
          <li>
            {ar ? (
              <>
                حفظت الكلمة؟ اضغط <strong>أعرفها</strong>، فتمتلئ لؤلؤة.
              </>
            ) : (
              <>
                Learned the word? Tap <strong>I know it</strong>, and a pearl fills.
              </>
            )}
          </li>
          <li>{t('It comes back a few days later, so you don’t forget it.', 'ثم تعود إليك بعد أيام حتى لا تنساها.')}</li>
        </ol>
        <p className="journey-label">{t('How many new words a day?', 'كم كلمة جديدة كل يوم؟')}</p>
        <GoalChoice value={goal} onPick={pick} />
        <div className="modal-actions journey-actions">
          <button type="button" className="btn btn-primary" onClick={begin} data-autofocus data-testid="welcome-begin">
            {t('Begin', 'ابدأ')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
