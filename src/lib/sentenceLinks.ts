// Word links (the owner, 9 Dec 2026): in the iPhone app a tap on a word of a card's example sentence, in
// the Arabic or the English, lights it and its counterpart in the other language. The pairs are in
// src/data/sentence-links.json, one string per example: the sentence's word counts ("6/11", Arabic/
// English, words split at spaces), then groups "a,b:x,y" (Arabic word numbers : English word numbers,
// counted from 0). A sentence edited since its links were made (its counts differ), or one without
// links, lights only the tapped word. The list loads only in the app, the first time a card shows.

export type Side = 'ar' | 'en';

/** A word of a card's example sentence, as drawn: its box as fractions of the card (from the top left). */
export interface SentenceWord {
  ex: number;
  side: Side;
  i: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** The words lit in example `ex`: these Arabic and English word numbers. */
export interface LitWords {
  ex: number;
  ar: number[];
  en: number[];
}

let links: Record<string, string[]> | null = null;
let loading: Promise<void> | null = null;

/** Loads the links once; a failed load is retried. */
export function loadSentenceLinks(): Promise<void> {
  loading ??= import('../data/sentence-links.json').then(
    (m) => {
      links = m.default as Record<string, string[]>;
    },
    (e: unknown) => {
      loading = null;
      throw e;
    },
  );
  return loading;
}

const count = (s: string) => s.trim().split(/\s+/).length;

/** The words linked to word `i` on `side` of a word's example `exIndex`, the tapped word included. */
export function linkedWords(
  entry: string | undefined,
  ex: { ar: string; en: string },
  exIndex: number,
  side: Side,
  i: number,
): LitWords {
  const alone = { ex: exIndex, ar: side === 'ar' ? [i] : [], en: side === 'en' ? [i] : [] };
  if (!entry) return alone;
  const [counts, ...groups] = entry.split(' ');
  if (counts !== `${count(ex.ar)}/${count(ex.en)}`) return alone;
  for (const g of groups) {
    const [ar, en] = g.split(':').map((p) => p.split(',').map(Number));
    if ((side === 'ar' ? ar : en).includes(i)) return { ex: exIndex, ar, en };
  }
  return alone;
}

/** The sentence word at a point on the card (fractions from the top left), if any. */
export function wordAt(words: readonly SentenceWord[], x: number, y: number): SentenceWord | undefined {
  // The tap's line, then the nearest word on it: a fingertip between two words still picks one.
  let best: SentenceWord | undefined;
  let bestD = 0.03;
  for (const w of words) {
    if (y < w.y0 || y > w.y1) continue;
    const d = x < w.x0 ? w.x0 - x : x > w.x1 ? x - w.x1 : 0;
    if (d <= bestD) {
      best = w;
      bestD = d;
    }
  }
  return best;
}

/** The iPhone app's lit words: the card they're on, and the boxes of that card's sentence words as drawn. */
export const cardLinks = {
  slug: '',
  lit: null as LitWords | null,
  /** The card the boxes below were drawn for. */
  drawn: '',
  words: [] as SentenceWord[],
};

/** A key that changes whenever what's lit changes (for redrawing). */
export const litKey = (lit: LitWords | null) => (lit ? `${lit.ex}|${lit.ar.join(',')}|${lit.en.join(',')}` : '');

/**
 * A tap on the focused card away from its headword, at `x`, `y` (fractions of the card from the top
 * left): lights the tapped sentence word and its counterpart, or puts the light out (a tap on a lit
 * word, or anywhere else on the card). Returns what's lit now, for the voice to say.
 */
export function tapCard(slug: string, examples: readonly { ar: string; en: string }[], x: number, y: number): LitWords | null {
  const hit = cardLinks.drawn === slug ? wordAt(cardLinks.words, x, y) : undefined;
  const lit = cardLinks.slug === slug ? cardLinks.lit : null;
  reading = false;
  cardLinks.slug = slug;
  if (!hit || !examples[hit.ex] || (lit && lit.ex === hit.ex && lit[hit.side].includes(hit.i))) {
    cardLinks.lit = null;
    return null;
  }
  cardLinks.lit = linkedWords(links?.[slug]?.[hit.ex], examples[hit.ex], hit.ex, hit.side, hit.i);
  return cardLinks.lit;
}

/** True while the light shows the word being read (not a tapped one). */
let reading = false;

/**
 * The reading light (the owner, 9 Dec 2026): while the app reads a card's sentence aloud, word `word` of
 * example `ex` (of `n` words as spoken) lights with its counterpart, like a tapped one; -1 puts the
 * light out when the sentence ends. A sentence edited since its audio was made (`n` differs) stays dark.
 */
export function readWord(slug: string, examples: readonly { ar: string; en: string }[], ex: number, n: number, word: number) {
  const sentence = examples[ex];
  if (word < 0 || !sentence || count(sentence.ar) !== n) {
    if (reading && cardLinks.slug === slug) cardLinks.lit = null;
    reading = false;
    return;
  }
  reading = true;
  cardLinks.slug = slug;
  cardLinks.lit = linkedWords(links?.[slug]?.[ex], sentence, ex, 'ar', word);
}
