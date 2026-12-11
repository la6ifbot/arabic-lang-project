import { describe, expect, it } from 'vitest';
import words from '../../src/data/words.json';
import { addDays, amsterdamDate, pearlForDate, pearlOfTheDay } from '../../shared/pearlOfTheDay';
import { DAYS, widgetWords } from '../../scripts/ios-widget.mjs';
import type { Word } from '../../src/types';

const WORDS = words as Word[];

describe('the iPhone widget’s words (scripts/ios-widget.mjs)', () => {
  it('shows the same word each day as the site and the email', () => {
    const start = '2026-12-10';
    const data = widgetWords(WORDS, start, 60);
    expect(data.start).toBe(start);
    expect(data.days).toHaveLength(60);
    data.days.forEach((i, n) => {
      const w = WORDS.find((x) => x.slug === pearlForDate(addDays(start, n), WORDS))!;
      expect(data.words[i], addDays(start, n)).toEqual([w.ar, w.translit, w.meanings[0], w.examples[0].ar, w.examples[0].en, w.slug]);
    });
  });

  it('starts today, on today’s Pearl of the Day, and looks a year ahead', () => {
    const data = widgetWords(WORDS);
    expect(data.start).toBe(amsterdamDate());
    expect(data.words[data.days[0]][0]).toBe(WORDS.find((w) => w.slug === pearlOfTheDay(WORDS).slug)!.ar);
    expect(DAYS).toBeGreaterThanOrEqual(365);
  });
});
