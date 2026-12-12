// Root families (Phase 0.9, thread 4, decisions 18–21). A word's root is in words.json (`root`, letters
// separated by spaces, from the Sheet); what a root means and its well-known relatives are in the registry,
// src/data/roots.json. Rules: scripts/lib/root-schema.mjs. How to write them: docs/CONTENT.md, "Roots".

/** The dictionaries a root is checked against (the same four as the words). */
export const ROOT_SOURCES = ['Lane', 'Lisān al-ʿArab', 'al-Muʿjam al-Wasīṭ', 'Hans Wehr'] as const;
export type RootSource = (typeof ROOT_SOURCES)[number];

/** A well-known word from the same root that isn't a Durar card (cards with the root join the family by themselves). */
export interface RootRelative {
  /** Fully vowelled. */
  ar: string;
  translit: string;
  meaning: string;
}

export interface RootEntry {
  /** The root letters, separated by spaces, hamza written ء: "ك ت ب". */
  letters: string;
  /** What the root is about, in our own words (dictionaries are references, never copied). */
  meaning: { en: string; ar: string };
  /** 2–4 relatives. */
  relatives: RootRelative[];
  /** Which of ROOT_SOURCES were checked. */
  sources: RootSource[];
}

/**
 * Each root letter's code in a root page's address (/root/<id>): plain a–z, with the dotted letters
 * doubled so no two roots share an address (the owner's choice, 7 Dec 2026). ʿayn is e, hamza is a.
 */
export const ROOT_LETTER_CODES: Readonly<Record<string, string>> = {
  ء: 'a',
  ب: 'b',
  ت: 't',
  ث: 'th',
  ج: 'j',
  ح: 'hh',
  خ: 'kh',
  د: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sh',
  ص: 'ss',
  ض: 'dd',
  ط: 'tt',
  ظ: 'zz',
  ع: 'e',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ي: 'y',
};

/** A root's letters as a list, with hamza on a seat (أ, as some roots in words.json write it) read as ء. */
export const rootLetters = (root: string): string[] =>
  root
    .trim()
    .split(/\s+/)
    .map((c) => (c === 'أ' ? 'ء' : c));

/** The same root however it's written: “أ م ل” and “ء م ل” are one root. */
export const sameRoot = (a: string, b: string) => rootLetters(a).join(' ') === rootLetters(b).join(' ');

/** A root page's address segment: “ك ت ب” → “k-t-b”, “ص ب ر” → “ss-b-r”, “ع ش ق” → “e-sh-q”. */
export function rootId(root: string): string {
  return rootLetters(root)
    .map((c) => {
      const code = ROOT_LETTER_CODES[c];
      if (!code) throw new Error(`rootId: “${c}” is not a root letter`);
      return code;
    })
    .join('-');
}
