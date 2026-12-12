import { useEffect, useId, useState } from 'react';
import INTROS from '../data/topic-intros.json';
import TITLES from '../data/topic-titles.json';
import { isNativeApp } from '../lib/nativeApp';
import { TOPIC_BY_ID, topicSlugs } from '../lib/topics';
import { useT, useUiDir, useUiLang } from '../lib/uiLang';
import { closeTopicIntro } from '../state/dialogs';
import { markTopicIntroSeen } from '../state/topicIntro';
import { Modal } from './Modal';

/** A sea's short introduction in the iPhone app, in English and Arabic (src/data/topic-intros-app.json). */
type AppIntros = Record<string, Record<'en' | 'ar', { title: string; text: string[] }>>;
const APP = isNativeApp();
let appIntros: AppIntros | null = null;

/**
 * “About this part of the sea” (Phase 0.9, decision 13): a topic's introduction, in the same dark-glass
 * sheet as “What is Durar?”. It opens by itself for a visitor who arrived on the topic's address, and
 * from the topic picker. The same text as the prerendered topic page, so what a search finds is what
 * a visitor reads. Its own chunk: the intros load only when one opens.
 *
 * In the iPhone app (the owner, 10 Dec 2026: "Decrease the amount of text here and make it more summerized
 * and poetic ... Translate it to arabic") each sea has a short, poetic introduction of its own, in the
 * menus' language (src/lib/uiLang.ts); it loads only in the app.
 */
export default function TopicIntroModal({ topic }: { topic: string }) {
  const titleId = useId();
  const descId = useId();
  const t = TOPIC_BY_ID.get(topic);
  const tr = useT();
  const lang = useUiLang((s) => s.lang);
  const dir = useUiDir();
  const [, setLoaded] = useState(appIntros !== null);
  useEffect(() => {
    if (APP && !appIntros)
      void import('../data/topic-intros-app.json').then(
        (m) => {
          appIntros = m.default as AppIntros;
          setLoaded(true);
        },
        () => {},
      );
  }, []);
  const short = APP ? appIntros?.[topic]?.[lang] : undefined;
  const intro = short ? short.text : (INTROS as Record<string, string[]>)[topic];
  const title = short ? short.title : (TITLES as Record<string, string>)[topic];

  useEffect(() => markTopicIntroSeen(topic), [topic]);

  // In the app, nothing until its own text has loaded (a moment), so the long one never flashes.
  if (!t || !intro || !title || (APP && !appIntros)) return null;
  const count = topicSlugs(topic).length;
  return (
    <Modal labelledBy={titleId} describedBy={descId} onClose={closeTopicIntro} className="topic-intro-modal" {...(APP ? dir : {})}>
      <button type="button" className="modal-close" onClick={closeTopicIntro} aria-label={tr('Close', 'إغلاق')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <div className="modal-pearl" aria-hidden="true" />
      <h2 id={titleId} className="modal-title">
        {title}
      </h2>
      {APP && lang === 'ar' ? (
        <p className="modal-reason">
          <span className="modal-reason-word">{t.name.ar}</span> · {count} كلمة
        </p>
      ) : (
        <p className="modal-reason">
          <span className="modal-reason-word" lang="ar" dir="rtl">
            {t.name.ar}
          </span>{' '}
          {t.name.en} · {count} words
        </p>
      )}
      {/* It scrolls on a small screen, so the keyboard can reach it (arrows, Page Down). Focus starts on
          Close, at the top, so the sheet opens at its beginning. */}
      <div className="modal-body" tabIndex={0} aria-labelledby={titleId} role="region" data-testid="topic-intro" data-topic={topic}>
        {intro.map((p, i) => (
          <p key={i} id={i === 0 ? descId : undefined} className="modal-text">
            {p}
          </p>
        ))}
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-primary" onClick={closeTopicIntro}>
          {tr('Explore the words', 'استكشف الكلمات')}
        </button>
      </div>
    </Modal>
  );
}
