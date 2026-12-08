import { describe, expect, it } from 'vitest';
import learn from '../../src/data/learn.json';
import words from '../../src/data/words.json';
import { markHardWords } from '../../src/lib/hardWords';
import type { Gloss } from '../../src/lib/wordDetails';

const plain = (s: string) => s.replace(/[ً-ْٰـ]/g, '').replace(/[أإآ]/g, 'ا');
const LISTS = learn as Record<string, Gloss[]>;

describe('words to learn (src/data/learn.json, the iPhone app)', () => {
  it('every sentence of every word has exactly one, in order', () => {
    expect(Object.keys(LISTS)).toEqual(words.map((w) => w.slug));
    for (const w of words) expect(LISTS[w.slug].map((g) => g.ex), w.slug).toEqual(w.examples.map((_, i) => i));
  });

  it('each is in its sentence, can be marked there, has a meaning and names its dictionary', () => {
    for (const w of words) {
      for (const g of LISTS[w.slug]) {
        const sentence = w.examples[g.ex].ar;
        expect(plain(sentence), `${w.slug}: ${g.w}`).toContain(plain(g.w));
        expect(markHardWords(sentence, [g.w]).some((p) => p.hard), `${w.slug}: ${g.w}`).toBe(true);
        expect(g.en.trim().length, `${w.slug}: ${g.w}`).toBeGreaterThan(2);
        expect(g.src).toBe('Hans Wehr');
        expect(plain(g.ar), w.slug).not.toBe(plain(w.ar));
      }
    }
  });
});
