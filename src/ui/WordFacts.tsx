import { wordSections, type PageTopic } from '../../shared/wordPage';
import { useFullWord } from '../lib/fullWord';
import { TOPIC_BY_ID } from '../lib/topics';
import { WORD_BY_SLUG } from '../lib/words';
import { useDurar } from '../state/store';

/**
 * How to say and write the focused word, for screen readers and search engines (Phase 0.9, decision
 * 12): the prerendered word page's sections (shared/wordPage.ts), less the meanings and examples that
 * the card's mirror (Announcer.tsx) already reads. Not a live region, so a swipe doesn't read it all
 * out, and plain text only (no links or players), since it isn't visible. Its own chunk: the letters
 * table comes with it.
 */
export default function WordFacts() {
  const slug = useDurar((s) => s.order[0]);
  const word = useFullWord(WORD_BY_SLUG.get(slug)!);
  const topics = word.topics.map((id) => TOPIC_BY_ID.get(id)).filter((t): t is NonNullable<typeof t> => !!t) as PageTopic[];
  const html = wordSections(word, { topics, interactive: false, meaning: false });
  return (
    <section
      className="sr-only"
      aria-label={`How to say and write ${word.translit}`}
      data-testid="word-facts"
      data-slug={slug}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
