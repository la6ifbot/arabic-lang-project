import { describe, expect, it } from 'vitest';
import learn from '../../src/data/learn.json';
import app from '../../src/data/learn.json?app';
import words from '../../src/data/words.json';
import { speech } from '../../shared/audio';
import { transliterate } from '../../shared/translit';
import { learnJobs, speechJobs } from '../../scripts/voice.mjs';

const LISTS = learn as Record<string, { ex: number; ar: string }[]>;
const norm = (s: string) => s.toLowerCase().replace(/-/g, ' ').trim();

describe('English letters for vowelled Arabic (shared/translit.ts)', () => {
  it('spells every headword exactly as its own transliteration', () => {
    for (const w of words) expect(norm(transliterate(w.ar)), w.slug).toBe(norm(w.translit));
  });

  it('knows the endings: tanwīn, a lost ī, ى and ة, the article and a construct', () => {
    const cases: [string, string][] = [
      ['أَحْيَانًا', 'aḥyānan'],
      ['شُكْرًا', 'shukran'],
      ['جِدًّا', 'jiddan'],
      ['رِضًا', 'riḍā'],
      ['نَدًى', 'nadā'],
      ['وَادٍ', 'wādī'],
      ['قَاضٍ', 'qāḍī'],
      ['ذِكْرَى', 'dhikrā'],
      ['مِرْآة', 'mirʾāh'],
      ['آخِر', 'ākhir'],
      ['اِبْتِسَامَة', 'ibtisāmah'],
      ['العَرَبِيَّة', 'al ʿarabiyyah'],
      ['سُرَّة الفَرَس', 'surrat al faras'],
      ['بَدَوِيّ', 'badawī'],
      ['قَرَأَ', 'qaraʾa'],
      ['رَأَى', 'raʾā'],
    ];
    for (const [ar, tr] of cases) expect(transliterate(ar), ar).toBe(tr);
  });

  it('gives every word to learn a spelling in plain and accented Latin letters only', () => {
    for (const [slug, list] of Object.entries(LISTS))
      for (const g of list) expect(transliterate(g.ar), `${slug}: ${g.ar}`).toMatch(/^[a-zāīūḥṣḍṭẓʿʾ ]+$/);
  });
});

describe('the iPhone app’s words to learn, with a way to say them (learn.json?app)', () => {
  it('each comes with its English letters and its audio, which CI makes', () => {
    const made = new Set([...speechJobs(words), ...learnJobs(LISTS)].map((j) => j.key));
    for (const [slug, list] of Object.entries(app)) {
      list.forEach((g, i) => {
        expect(g.ar).toBe(LISTS[slug][i].ar);
        expect(g.tr, `${slug}: ${g.ar}`).toBe(transliterate(g.ar));
        expect(g.audio, `${slug}: ${g.ar}`).toBe(speech({ ar: g.ar }).key);
        expect(made.has(g.audio), `${slug}: ${g.ar}`).toBe(true);
      });
    }
  });

  it('a word to learn read like a headword shares its file', () => {
    const headwords = new Set(speechJobs(words).map((j) => j.key));
    const shared = learnJobs(LISTS).filter((j) => headwords.has(j.key));
    expect(shared.length).toBeGreaterThan(0);
    expect(new Set(learnJobs(LISTS).map((j) => j.key)).size).toBe(learnJobs(LISTS).length);
  });
});
