import { useT } from '../lib/uiLang';
import { useDurar } from '../state/store';

/**
 * The bottom row (Phase 0.9, decision 6): Previous on the left, Next on the right, and “I know it”
 * between them for anyone who doesn't swipe. Each points the way its card goes, as the swipe and the
 * arrow keys do (the owner, 6 Dec). Each has its icon and its word on screen (on phones the word sits
 * under a round button). In the app's Arabic, their words are Arabic (the owner, 23 Dec 2026).
 */
export function SwipeControls({ onUse }: { onUse: () => void }) {
  const next = useDurar((s) => s.next);
  const previous = useDurar((s) => s.previous);
  const know = useDurar((s) => s.know);
  const canGoBack = useDurar((s) => s.history.length > 0);
  const t = useT();
  const prev = t('Previous', 'السابق');
  const known = t('I know it', 'أعرفها');
  const nextWord = t('Next', 'التالي');
  return (
    <div className="controls" data-testid="swipe-controls">
      <button
        type="button"
        className="ctrl"
        onClick={() => {
          previous();
          onUse();
        }}
        disabled={!canGoBack}
        aria-keyshortcuts="ArrowLeft Backspace"
        aria-label={t('Previous word', 'الكلمة السابقة')}
        title={t('Previous (← or Backspace)', 'السابق (← أو Backspace)')}
        data-testid="btn-previous"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>{prev}</span>
        <small className="ctrl-under" aria-hidden="true">
          {prev}
        </small>
      </button>
      <button
        type="button"
        className="ctrl ctrl-know"
        onClick={() => {
          know();
          onUse();
        }}
        aria-keyshortcuts="ArrowUp"
        aria-label={t('I know it — let it sink into the deep', 'أعرفها، لتغوص في الأعماق')}
        data-testid="btn-know"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 14.5 12 8.5l6 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>{known}</span>
        <small className="ctrl-under" aria-hidden="true">
          {known}
        </small>
      </button>
      <button
        type="button"
        className="ctrl"
        onClick={() => {
          next();
          onUse();
        }}
        aria-keyshortcuts="ArrowRight"
        aria-label={t('Next word', 'الكلمة التالية')}
        data-testid="btn-next"
      >
        <span>{nextWord}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m9.5 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <small className="ctrl-under" aria-hidden="true">
          {nextWord}
        </small>
      </button>
    </div>
  );
}
