import { TOPIC_INTROS_KEY } from '../account/storageKeys';
import { landingTopic } from '../lib/router';
import { openTopicIntro } from './dialogs';

/** Topics whose introduction has already opened by itself in this browser. */
function seenTopics(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(TOPIC_INTROS_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markTopicIntroSeen(topic: string) {
  const seen = seenTopics();
  if (seen.includes(topic)) return;
  try {
    localStorage.setItem(TOPIC_INTROS_KEY, JSON.stringify([...seen, topic]));
  } catch {
    /* storage blocked: it opens again next time */
  }
}

/**
 * Once the sea is ready, a visitor who arrived on a topic's address (/sea/<topic>, from a search or a
 * shared link) meets its introduction (Phase 0.9, decision 13): once per topic in this browser, and
 * never over another dialog. It opens again from the topic picker.
 */
export function introduceLandingTopic() {
  if (!landingTopic || document.body.dataset.modal || seenTopics().includes(landingTopic)) return;
  openTopicIntro(landingTopic);
}
