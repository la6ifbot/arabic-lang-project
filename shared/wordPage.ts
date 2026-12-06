// The readable part of a word page (Phase 0.9, decision 12): what a person, a screen reader or a
// search engine can read about a word without the 3D card. One builder for both the prerendered page
// (scripts/prerender.mjs) and the live page (src/ui/WordFacts.tsx), so the two never drift apart.
// Plain sentences, no keyword stuffing: it has to read naturally.
import { anatomy, countLabel, type Anatomy, type SyllableOverride } from './anatomy.js';
import { wordTerm } from './wordTitle.js';

export interface PageWord {
  slug: string;
  ar: string;
  translit: string;
  meanings: string[];
  examples?: { ar: string; en: string; source?: string }[];
  syllables?: SyllableOverride[];
}

export interface PageTopic {
  id: string;
  name: { en: string; ar: string };
}

export interface SectionOptions {
  /** The word's topics, in order. */
  topics: PageTopic[];
  /** The headword's recording (an MP3 URL), when there is one. */
  audio?: string;
  /**
   * The prerendered page: links and an audio player. The live page keeps its copy visually hidden for
   * screen readers and search engines, so it holds nothing focusable: plain text only.
   */
  interactive: boolean;
  /** Meanings and examples too. The live page leaves them to the card's own mirror (src/ui/Announcer.tsx). */
  meaning: boolean;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ar = (s: string) => `<span lang="ar" dir="rtl">${esc(s)}</span>`;
const section = (heading: string, body: string) => `<section><h2>${esc(heading)}</h2>${body}</section>`;

const list = (items: string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/** Which letters join the next one, in plain words (the Letters view says it with its pearl thread). */
function joins(a: Anatomy): string {
  const pairs = a.letters.filter((l, i) => a.letters[i + 1]?.word === l.word);
  if (!pairs.length) return '';
  const breaks = pairs.filter((l) => !l.joinsNext);
  if (!breaks.length) return 'Every letter joins the next.';
  if (breaks.length === pairs.length) return 'None of its letters join the next one.';
  const names = [...new Set(breaks.map((l) => l.info.name.tr))];
  return `Its letters join the next one, except ${list(names)}, which never ${names.length === 1 ? 'does' : 'do'}.`;
}

/** The sections, as HTML. Every piece of text is escaped. */
export function wordSections(w: PageWord, o: SectionOptions): string {
  const a = anatomy(w);
  const parts: string[] = [];

  if (o.meaning) {
    parts.push(
      section(
        w.meanings.length > 1 ? 'Meanings' : 'Meaning',
        w.meanings.length > 1 ? `<ul>${w.meanings.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : `<p>${esc(w.meanings[0])}</p>`,
      ),
    );
    if (w.examples?.length) {
      const items = w.examples.map(
        (ex) => `<li><p lang="ar" dir="rtl">${esc(ex.ar)}</p><p>${esc(ex.en)}</p>${ex.source ? `<p>— ${esc(ex.source)}</p>` : ''}</li>`,
      );
      parts.push(section(w.examples.length > 1 ? 'Examples' : 'Example', `<ul>${items.join('')}</ul>`));
    }
  }

  // Pronunciation. The syllables only when they're certain: the automatic split can be wrong for some
  // words, which wait for a native speaker's review (shared/anatomy.ts).
  const sure = !a.errors.length && !a.uncertain.length && a.syllables.length > 0;
  const syllables = a.syllables.map((s) => s.tr);
  const split = !sure ? '' : syllables.length === 1 ? ', in one syllable' : `, in ${syllables.length} syllables: ${esc(syllables.join(' · '))}`;
  let pron = `<p>${ar(w.ar)} is pronounced <i>${esc(w.translit)}</i>${split}.</p>`;
  if (o.interactive && o.audio) {
    pron += `<audio controls preload="none" src="${esc(o.audio)}"><a href="${esc(o.audio)}">Listen to ${esc(w.translit)}</a></audio>`;
  }
  parts.push(section('Pronunciation', pron));

  // How to write it: the letters in order, which of them join, and the doubled ones.
  if (!a.errors.length && a.letters.length) {
    const intro = `${ar(w.ar)}${a.words > 1 ? ` (${a.words} words)` : ''} is written with ${countLabel(a.count)}, from right to left.`;
    const joined = joins(a);
    const letters = a.letters.map(
      (l) =>
        `<li>${ar(l.base)} ${esc(l.info.name.tr)} (${ar(l.info.name.ar)}): ${esc(l.info.sound)}${l.doubled ? ', said twice (it carries a shadda)' : ''}</li>`,
    );
    parts.push(section('How to write it', `<p>${intro}${joined ? ` ${esc(joined)}` : ''}</p><ol>${letters.join('')}</ol>`));
  }

  // The root family (Phase 0.9, thread 4) goes here, between the letters and the topics.

  if (o.topics.length) {
    const names = o.topics.map((t) =>
      o.interactive ? `<a href="/sea/${esc(t.id)}">${esc(t.name.en)} · ${ar(t.name.ar)}</a>` : `${esc(t.name.en)} (${ar(t.name.ar)})`,
    );
    parts.push(section(o.topics.length > 1 ? 'Topics' : 'Topic', `<p>${esc(wordTerm(w))} belongs to ${names.join(', ')}.</p>`));
  }
  return parts.join('');
}
