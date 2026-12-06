import { describe, expect, it } from 'vitest';
import { wordSections } from '../../shared/wordPage';
import { searchTerm, TERM, wordTerm, wordTitle } from '../../shared/wordTitle';
import words from '../../src/data/words.json';
import type { Word } from '../../src/types';

const all = words as Word[];
const bySlug = (slug: string) => all.find((w) => w.slug === slug)!;

describe('word page titles (Phase 0.9, decision 12)', () => {
  it('follow the agreed pattern', () => {
    expect(wordTitle(bySlug('misk'))).toBe('Musk in Arabic: مِسْك (misk), meaning, pronunciation and how to write it | Durar');
  });

  it('are unique across every word', () => {
    const titles = all.map(wordTitle);
    expect(new Set(titles).size).toBe(all.length);
  });

  it('start with a short, capitalised search term for every word', () => {
    for (const w of all) {
      const term = wordTerm(w);
      expect(term, w.slug).toMatch(/^[A-Z]/);
      expect(term.length, w.slug).toBeLessThanOrEqual(45);
    }
  });

  it('take the first gloss, without a leading article', () => {
    expect(searchTerm('aubergine, eggplant')).toBe('Aubergine');
    expect(searchTerm('the qanun, a plucked zither of Arabic music')).toBe('Qanun');
    expect(searchTerm('Antares (literally, the heart of the scorpion)')).toBe('Antares');
    expect(searchTerm('the traces of an abandoned encampment — the ruins where classical poems begin')).toBe('Traces of an abandoned encampment');
    expect(searchTerm('dusk; the first darkness of night')).toBe('Dusk');
  });

  it('keep their hand-picked terms only for words that exist', () => {
    for (const slug of Object.keys(TERM)) expect(all.some((w) => w.slug === slug), slug).toBe(true);
    expect(wordTerm(bySlug('durrah'))).toBe('Pearl');
  });
});

describe('word page sections (Phase 0.9, decision 12)', () => {
  const topics = [{ id: 'water', name: { en: 'Sea & water', ar: 'البحر والماء' } }];

  it('say how to pronounce and write the word, in plain sentences', () => {
    const html = wordSections(bySlug('durrah'), { topics, interactive: false, meaning: false });
    expect(html).toContain('<h2>Pronunciation</h2>');
    expect(html).toContain('is pronounced <i>durrah</i>, in 2 syllables: dur · rah.');
    expect(html).toContain('is written with 3 letters, from right to left. None of its letters join the next one.');
    expect(html).toContain('said twice (it carries a shadda)');
    expect(html).toContain('Pearl belongs to Sea &amp; water');
    // The live copy: no meanings (the card's mirror has them) and nothing focusable.
    expect(html).not.toContain('<h2>Meaning');
    expect(html).not.toMatch(/<(a|audio|button)\b/);
  });

  it('name the letters that never join', () => {
    const html = wordSections(bySlug('sabbar'), { topics: [], interactive: false, meaning: false });
    expect(html).toContain('Its letters join the next one, except alif, which never does.');
  });

  it('give the prerendered page its meanings, examples, links and player', () => {
    const html = wordSections(bySlug('durrah'), { topics, audio: 'https://img.durar.space/audio/zayd/abc.mp3', interactive: true, meaning: true });
    expect(html).toContain('<h2>Meanings</h2>');
    expect(html).toContain('<h2>Examples</h2>');
    expect(html).toContain('<a href="/sea/water">');
    expect(html).toContain('<audio controls preload="none" src="https://img.durar.space/audio/zayd/abc.mp3">');
  });

  it('escape everything', () => {
    const w = { ...bySlug('misk'), meanings: ['<b>musk</b> & "amber"'], examples: [{ ar: 'مسك', en: '<script>x</script>' }] };
    const html = wordSections(w, { topics: [], interactive: true, meaning: true });
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;b&gt;musk&lt;/b&gt; &amp; &quot;amber&quot;');
  });

  it('build for every word without a data problem', () => {
    for (const w of all) {
      const html = wordSections(w, { topics: [], interactive: true, meaning: true });
      expect(html, w.slug).toContain('<h2>How to write it</h2>');
      expect(html, w.slug).toContain('<h2>Pronunciation</h2>');
    }
  });
});
