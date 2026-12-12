import { describe, expect, it } from 'vitest';
import app from '../../src/data/topic-intros-app.json';
import site from '../../src/data/topic-intros.json';
import topics from '../../src/data/topics.json';

const APP = app as Record<string, Record<'en' | 'ar', { title: string; text: string[] }>>;
const SITE = site as Record<string, string[]>;
const words = (paras: string[]) => paras.join(' ').trim().split(/\s+/).length;

describe('the iPhone app’s short sea introductions (src/data/topic-intros-app.json)', () => {
  // The owner, 10 Dec 2026: "Decrease the amount of text here and make it more summerized and poetic ...
  // Translate it to arabic".
  it('every sea has one in English and in Arabic, a title and two short paragraphs', () => {
    expect(Object.keys(APP).sort()).toEqual(topics.map((t) => t.id).sort());
    for (const [id, both] of Object.entries(APP)) {
      for (const lang of ['en', 'ar'] as const) {
        expect(both[lang].title.trim().length, `${id} ${lang}`).toBeGreaterThan(3);
        expect(both[lang].text, `${id} ${lang}`).toHaveLength(2);
      }
      expect(both.ar.title + both.ar.text.join(''), id).toMatch(/[؀-ۿ]/);
      expect(both.en.title, id).not.toMatch(/[؀-ۿ]/);
    }
  });

  it('each is a fraction of the website’s introduction (which stays for search)', () => {
    for (const [id, both] of Object.entries(APP)) {
      expect(words(both.en.text), id).toBeLessThanOrEqual(75);
      expect(words(both.en.text), id).toBeLessThan(words(SITE[id]) / 2);
      expect(words(both.ar.text), id).toBeLessThanOrEqual(70);
    }
  });
});
