import { describe, expect, it } from 'vitest';
import links from '../../src/data/sentence-links.json';
import words from '../../src/data/words.json';
import { linkedWords, wordAt, type SentenceWord } from '../../src/lib/sentenceLinks';

const LINKS = links as Record<string, string[]>;
const count = (s: string) => s.trim().split(/\s+/).length;

describe('word links (src/data/sentence-links.json, the iPhone app)', () => {
  it('every sentence of every word has its links, made for the sentence as it is now', () => {
    expect(Object.keys(LINKS)).toEqual(words.filter((w) => w.examples.length).map((w) => w.slug));
    for (const w of words) {
      expect(LINKS[w.slug]?.length ?? 0, w.slug).toBe(w.examples.length);
      w.examples.forEach((ex, i) => {
        // A sentence edited since: link its words again (docs/IOS-APP.md, “Word links”).
        expect(LINKS[w.slug][i].split(' ')[0], `${w.slug} #${i}: ${ex.ar} / ${ex.en}`).toBe(`${count(ex.ar)}/${count(ex.en)}`);
      });
    }
  });

  it('each link joins words that are in their sentences, and no word is in two links', () => {
    for (const w of words) {
      w.examples.forEach((ex, i) => {
        const [, ...groups] = LINKS[w.slug][i].split(' ');
        const seen = { ar: new Set<number>(), en: new Set<number>() };
        for (const g of groups) {
          expect(g, `${w.slug} #${i}`).toMatch(/^\d+(,\d+)*:\d+(,\d+)*$/);
          const [ar, en] = g.split(':').map((p) => p.split(',').map(Number));
          for (const [side, nums, n] of [['ar', ar, count(ex.ar)], ['en', en, count(ex.en)]] as const) {
            for (const k of nums) {
              expect(k, `${w.slug} #${i} ${g}`).toBeLessThan(n);
              expect(seen[side].has(k), `${w.slug} #${i}: ${side} word ${k} twice`).toBe(false);
              seen[side].add(k);
            }
          }
        }
      });
    }
  });

  it('every Arabic word of a card’s sentence lights some English (the owner, 24 Dec 2026)', () => {
    // A small word without English of its own (على in تصطف على, “line”) goes with the word it belongs to.
    const alone = words.flatMap((w) =>
      w.examples[0].ar
        .trim()
        .split(/\s+/)
        .filter((_, i) => !linkedWords(LINKS[w.slug][0], w.examples[0], 0, 'ar', i).en.length)
        .map((ar) => `${w.slug}: ${ar}`),
    );
    expect(alone).toEqual([]);
  });

  it('a tapped word lights its counterpart, from either side', () => {
    const ex = { ar: 'هذه القصيدة درة الديوان.', en: 'This poem is the pearl of the whole collection.' };
    const entry = '4/9 0:0 1:1 2:2,3,4 3:5,6,7,8';
    expect(linkedWords(entry, ex, 0, 'ar', 2)).toEqual({ ex: 0, ar: [2], en: [2, 3, 4] });
    expect(linkedWords(entry, ex, 0, 'en', 7)).toEqual({ ex: 0, ar: [3], en: [5, 6, 7, 8] });
  });

  it('with no links, or links made for a sentence since changed, only the tapped word lights', () => {
    const ex = { ar: 'هذه القصيدة درة الديوان كله.', en: 'This poem is the pearl of the whole collection.' };
    expect(linkedWords('4/9 0:0 1:1 2:2,3,4 3:5,6,7,8', ex, 1, 'ar', 2)).toEqual({ ex: 1, ar: [2], en: [] });
    expect(linkedWords(undefined, ex, 0, 'en', 4)).toEqual({ ex: 0, ar: [], en: [4] });
    // A word without a counterpart (“is” in some sentences) lights alone.
    expect(linkedWords('2/3 0:0 1:2', { ar: 'الصبر جميل', en: 'Patience is beautiful' }, 0, 'en', 1)).toEqual({ ex: 0, ar: [], en: [1] });
  });

  it('a tap finds the word on its line, or the nearest one when it falls between two', () => {
    const box = (i: number, x0: number, x1: number): SentenceWord => ({ ex: 0, side: 'en', i, x0, x1, y0: 0.6, y1: 0.64 });
    const words = [box(0, 0.2, 0.3), box(1, 0.3, 0.45), box(2, 0.45, 0.6)];
    expect(wordAt(words, 0.35, 0.62)?.i).toBe(1);
    expect(wordAt(words, 0.61, 0.62)?.i).toBe(2);
    expect(wordAt(words, 0.7, 0.62)).toBeUndefined();
    expect(wordAt(words, 0.35, 0.7)).toBeUndefined();
  });
});
