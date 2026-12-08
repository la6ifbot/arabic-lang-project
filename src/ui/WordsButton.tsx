import { useGlosses } from '../lib/fullWord';
import { useLearnWords } from '../lib/learnWords';
import { isNativeApp } from '../lib/nativeApp';
import { WORD_BY_SLUG } from '../lib/words';
import { openWords } from '../state/dialogs';

/**
 * “Hard words”: short meanings for the harder words in the card's sentences (only on cards that have
 * some). In the iPhone app, “Words to learn”: one easy word from each sentence (src/lib/learnWords.ts).
 */
export function WordsButton({ slug }: { slug: string }) {
  const word = WORD_BY_SLUG.get(slug);
  const app = isNativeApp();
  const glosses = useGlosses(slug);
  const learn = useLearnWords(slug, app);
  if (!word || !(app ? learn : glosses).length) return null;
  return (
    <button
      type="button"
      className="anatomy-btn words-btn"
      aria-label={app ? 'Words to learn from the sentence' : 'Hard words in the sentence'}
      aria-haspopup="dialog"
      aria-keyshortcuts="W"
      title={app ? 'Words to learn (W)' : 'Hard words (W)'}
      onClick={() => openWords(slug)}
      data-testid="words-button"
    >
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle className="anatomy-ring" cx="16" cy="16" r="10.5" />
        <path d="M10.5 12.2c2-.9 3.9-.7 5.5.5 1.6-1.2 3.5-1.4 5.5-.5v8.6c-2-.9-3.9-.7-5.5.5-1.6-1.2-3.5-1.4-5.5-.5z" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M16 12.7v8.6" fill="none" stroke="currentColor" strokeWidth="0.9" opacity="0.7" />
      </svg>
      {/* Written on screen (Phase 0.9, decision 10): a tester looked for this without seeing the icon. */}
      <span className="words-label" aria-hidden="true">
        {app ? 'Words to learn' : 'Hard words'}
      </span>
    </button>
  );
}
