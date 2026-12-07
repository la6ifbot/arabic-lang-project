import { useEffect, useId } from 'react';
import INTROS from '../data/topic-intros.json';
import TITLES from '../data/topic-titles.json';
import { TOPIC_BY_ID, topicSlugs } from '../lib/topics';
import { closeTopicIntro } from '../state/dialogs';
import { markTopicIntroSeen } from '../state/topicIntro';
import { Modal } from './Modal';

/**
 * “About this part of the sea” (Phase 0.9, decision 13): a topic's introduction, in the same dark-glass
 * sheet as “What is Durar?”. It opens by itself for a visitor who arrived on the topic's address, and
 * from the topic picker. The same text as the prerendered topic page, so what a search finds is what
 * a visitor reads. Its own chunk: the intros load only when one opens.
 */
export default function TopicIntroModal({ topic }: { topic: string }) {
  const titleId = useId();
  const descId = useId();
  const t = TOPIC_BY_ID.get(topic);
  const intro = (INTROS as Record<string, string[]>)[topic];
  const title = (TITLES as Record<string, string>)[topic];

  useEffect(() => markTopicIntroSeen(topic), [topic]);

  if (!t || !intro || !title) return null;
  return (
    <Modal labelledBy={titleId} describedBy={descId} onClose={closeTopicIntro} className="topic-intro-modal">
      <button type="button" className="modal-close" onClick={closeTopicIntro} aria-label="Close">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <div className="modal-pearl" aria-hidden="true" />
      <h2 id={titleId} className="modal-title">
        {title}
      </h2>
      <p className="modal-reason">
        <span className="modal-reason-word" lang="ar" dir="rtl">
          {t.name.ar}
        </span>{' '}
        {t.name.en} · {topicSlugs(topic).length} words
      </p>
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
          Explore the words
        </button>
      </div>
    </Modal>
  );
}
