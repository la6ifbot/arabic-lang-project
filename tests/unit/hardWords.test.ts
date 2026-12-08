import { expect, test } from 'vitest';
import glosses from '../../src/data/glosses.json';
import words from '../../src/data/words.json';
import { markHardWords } from '../../src/lib/hardWords';

const hardRuns = (sentence: string, ws: string[]) =>
  markHardWords(sentence, ws)
    .filter((p) => p.hard)
    .map((p) => p.text);

test('marks whole words, past short vowels and the hamza on alif, without the punctuation', () => {
  expect(hardRuns('كان الغوص بحثًا عن اللؤلؤ مهنة أهل الخليج قديمًا.', ['مهنة'])).toEqual(['مهنة']);
  expect(hardRuns('كان الغوص بحثًا عن اللؤلؤ مهنة أهل الخليج قديمًا.', ['قديما'])).toEqual(['قديمًا']);
  expect(hardRuns('ألّف الخوارزمي كتابًا في الجبر والمقابلة.', ['ألف'])).toEqual(['ألّف']);
  expect(hardRuns('فهل ساءلوا الغواص عن صدفاتي', ['ساءلوا', 'الغواص'])).toEqual(['ساءلوا', 'الغواص']);
  // Part of a longer word: the whole word is marked, so its letters stay joined.
  expect(hardRuns('والمقابلة.', ['مقابلة'])).toEqual(['والمقابلة']);
});

test('keeps the sentence whole, in order', () => {
  const s = 'الغوص في الكتب متعة لا تنتهي.';
  const parts = markHardWords(s, ['متعة']);
  expect(parts.map((p) => p.text).join('')).toBe(s);
  expect(parts.map((p) => p.hard)).toEqual([false, true, false]);
  expect(markHardWords(s, [])).toEqual([{ text: s, hard: false }]);
});

test('every hard word in the data is found in its sentence', () => {
  const bySlug = new Map(words.map((w) => [w.slug, w]));
  const missing: string[] = [];
  for (const [slug, list] of Object.entries(glosses as Record<string, { ex: number; w: string }[]>)) {
    for (const g of list) {
      const sentence = bySlug.get(slug)!.examples[g.ex].ar;
      if (!markHardWords(sentence, [g.w]).some((p) => p.hard)) missing.push(`${slug} #${g.ex} ${g.w}`);
    }
  }
  expect(missing).toEqual([]);
});
