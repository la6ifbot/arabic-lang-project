import { useId } from 'react';
import { useFullWord, useGlosses } from '../lib/fullWord';
import { markHardWords } from '../lib/hardWords';
import { isNativeApp } from '../lib/nativeApp';
import { WORD_BY_SLUG } from '../lib/words';
import { closeWords, useDialogs } from '../state/dialogs';
import { Modal } from './Modal';

/** A meaning in English with Arabic in it: each Arabic run is isolated, so brackets stay in place. */
const mixed = (text: string) =>
  text.split(/([\u0600-\u06FF][\u0600-\u06FF\s:]*[\u0600-\u06FF]|[\u0600-\u06FF])/).map((part, i) =>
    i % 2 ? (
      <bdi key={i} lang="ar">
        {part}
      </bdi>
    ) : (
      part
    ),
  );

/**
 * The harder words of the card's example sentences, each with its dictionary form and a short meaning,
 * grouped under the sentence they come from. The meanings follow Hans Wehr's dictionary, or Lane's
 * Lexicon for older, classical words (named on each line).
 *
 * In the iPhone app (8 Dec 2026, app only for now) it is a centred box that says what it lists, and
 * each sentence has its hard words marked and its English translation under it.
 */
export default function WordsDialog() {
  const slug = useDialogs((s) => s.words)!;
  const core = WORD_BY_SLUG.get(slug)!;
  const word = useFullWord(core);
  const glosses = useGlosses(slug);
  const titleId = useId();
  const groups = (word.examples ?? []).map((ex, i) => ({ ex, items: glosses.filter((g) => g.ex === i) })).filter((g) => g.items.length);
  const app = isNativeApp();

  return (
    <Modal
      labelledBy={titleId}
      onClose={closeWords}
      className={app ? 'words-modal words-modal-app' : 'words-modal'}
      backdropClassName={app ? 'words-backdrop-app' : ''}
    >
      <button type="button" className="modal-close" onClick={closeWords} aria-label="Close">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <h2 id={titleId} className="modal-title">
        Hard words
      </h2>
      {app && <p className="words-intro">The less common words in this card’s sentences, and what they mean.</p>}
      <div className="modal-body" data-testid="words-dialog">
        {groups.map(({ ex, items }, i) => (
          <section key={i} className="words-group">
            <p className="words-sentence" lang="ar" dir="rtl">
              {app
                ? markHardWords(
                    ex.ar,
                    items.map((g) => g.w),
                  ).map((part, k) =>
                    part.hard ? (
                      <mark key={k} className="words-hard">
                        {part.text}
                      </mark>
                    ) : (
                      part.text
                    ),
                  )
                : ex.ar}
            </p>
            {app && ex.en && <p className="words-translation">{ex.en}</p>}
            <dl className="words-list">
              {items.map((g) => (
                <div key={g.w} className="words-item">
                  <dt lang="ar" dir="rtl">
                    {g.ar}
                  </dt>
                  <dd>
                    {mixed(g.en)}
                    <span className="words-src"> · {g.src}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-primary" onClick={closeWords} data-autofocus>
          Back to the card
        </button>
      </div>
    </Modal>
  );
}
