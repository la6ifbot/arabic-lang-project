import { useId } from 'react';
import { useFullWord, useGlosses } from '../lib/fullWord';
import { markHardWords } from '../lib/hardWords';
import { useLearnWords, type LearnWord } from '../lib/learnWords';
import { isNativeApp } from '../lib/nativeApp';
import { useT, useUiLang } from '../lib/uiLang';
import { useVoiceModule } from '../lib/voiceLoader';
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
 * In the iPhone app (the owner, 8–9 Dec 2026) it is “Words to learn” instead: one easy, everyday word from
 * each sentence (src/lib/learnWords.ts), so learning feels easier rather than harder. In a centred box,
 * each sentence's word comes first with its speaker and how to say it in English letters (the owner, 9 Dec
 * 2026), then its meaning, the sentence with the word marked and its translation; the dictionary is
 * named once at the end.
 */
export default function WordsDialog() {
  const slug = useDialogs((s) => s.words)!;
  const core = WORD_BY_SLUG.get(slug)!;
  const word = useFullWord(core);
  const app = isNativeApp();
  // In the app its title, source line and button follow the menus' language (src/lib/uiLang.ts); the
  // meanings stay in English, as they teach the words.
  const t = useT();
  const ar = useUiLang((s) => s.lang === 'ar');
  const glosses = useGlosses(slug);
  const learn = useLearnWords(slug, app);
  const voice = useVoiceModule();
  const Say = app ? voice?.LearnSpeaker : undefined;
  const list = app ? learn : glosses;
  const titleId = useId();
  const groups = (word.examples ?? []).map((ex, i) => ({ ex, items: list.filter((g) => g.ex === i) })).filter((g) => g.items.length);

  return (
    <Modal
      labelledBy={titleId}
      onClose={closeWords}
      className={app ? 'words-modal words-modal-app' : 'words-modal'}
      backdropClassName={app ? 'words-backdrop-app' : ''}
    >
      <button type="button" className="modal-close" onClick={closeWords} aria-label={t('Close', 'إغلاق')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <h2 id={titleId} className="modal-title">
        {app ? <span lang={ar ? 'ar' : undefined}>{t('Words to learn', 'كلمات لتتعلّمها')}</span> : 'Hard words'}
      </h2>
      {app ? (
        <div className="modal-body" data-testid="words-dialog">
          {groups.map(({ ex, items }, i) => (
            <section key={i} className="learn-item">
              <div className="learn-head">
                <p className="learn-word" lang="ar" dir="rtl">
                  {items[0].ar}
                </p>
                {Say && <Say audio={(items[0] as LearnWord).audio} ar={items[0].ar} />}
              </div>
              <p className="learn-say" lang="ar-Latn" data-testid="learn-say">
                {(items[0] as LearnWord).tr}
              </p>
              <p className="learn-meaning">{mixed(items[0].en)}</p>
              <p className="learn-sentence" lang="ar" dir="rtl">
                {markHardWords(ex.ar, [items[0].w]).map((part, k) =>
                  part.hard ? (
                    <mark key={k} className="learn-mark">
                      {part.text}
                    </mark>
                  ) : (
                    part.text
                  ),
                )}
              </p>
              {ex.en && <p className="learn-translation">{ex.en}</p>}
            </section>
          ))}
          <p className="learn-source" lang={ar ? 'ar' : undefined} dir={ar ? 'rtl' : undefined}>
            {t('Meanings from Hans Wehr’s dictionary', 'المعاني من معجم هانز فير')}
          </p>
        </div>
      ) : (
        <div className="modal-body" data-testid="words-dialog">
          {groups.map(({ ex, items }, i) => (
            <section key={i} className="words-group">
              <p className="words-sentence" lang="ar" dir="rtl">
                {ex.ar}
              </p>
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
      )}
      <div className="modal-actions">
        <button type="button" className="btn btn-primary" onClick={closeWords} data-autofocus>
          {t('Back to the card', 'العودة إلى البطاقة')}
        </button>
      </div>
    </Modal>
  );
}
