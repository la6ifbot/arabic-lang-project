import { describe, expect, it } from 'vitest';
import intros from '../../src/data/topic-intros.json';
import titles from '../../src/data/topic-titles.json';
import topics from '../../src/data/topics.json';
import words from '../../src/data/words.json';

const T = titles as Record<string, string>;
const I = intros as Record<string, string[]>;
const ids = topics.map((t) => t.id);

describe('topic pages (Phase 0.9, decision 13)', () => {
  it('every topic has a search title and an introduction, and nothing else does', () => {
    expect(Object.keys(T).sort()).toEqual([...ids].sort());
    expect(Object.keys(I).sort()).toEqual([...ids].sort());
  });

  it('titles are unique and short enough to show whole in results', () => {
    expect(new Set(Object.values(T)).size).toBe(ids.length);
    for (const id of ids) expect(T[id].length, id).toBeLessThanOrEqual(60);
  });

  it('introductions run 150 to 300 words', () => {
    for (const id of ids) {
      const n = I[id].join(' ').split(/\s+/).length;
      expect(n, id).toBeGreaterThanOrEqual(150);
      expect(n, id).toBeLessThanOrEqual(300);
    }
  });

  it('introductions only bring up words that are in their topic', () => {
    // The transliterations an introduction names, written the way the cards write them.
    const translits = (id: string) => new Set(words.filter((w) => w.topics.includes(id)).map((w) => w.translit.toLowerCase()));
    const others = new Map(words.map((w) => [w.translit.toLowerCase(), w.topics]));
    for (const id of ids) {
      const mine = translits(id);
      const text = I[id].join(' ').toLowerCase();
      for (const [tr, wordTopics] of others) {
        // Only whole, distinctive names (at least 5 letters with a diacritic), to keep this honest but quiet.
        if (tr.length < 5 || !/[āīūḥṣḍṭẓʿʾ]/.test(tr) || mine.has(tr)) continue;
        const re = new RegExp(`(^|[^\\p{L}])${tr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'u');
        expect(re.test(text), `${id} mentions ${tr}, which is in ${wordTopics.join(', ')}`).toBe(false);
      }
    }
  });
});
