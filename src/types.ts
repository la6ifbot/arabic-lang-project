export interface Example {
  /** Arabic sentence (diacritics optional). */
  ar: string;
  /** English translation. */
  en: string;
  /** Attribution for quotations or proverbs. */
  source?: string;
  /** A pronunciation fix for this sentence's audio (shared/audio.ts). Build-time only. */
  say?: Say;
}

export interface Word {
  /** Stable, URL-safe id used for routes: /word/<slug>. */
  slug: string;
  /** Headword with full diacritics. */
  ar: string;
  translit: string;
  meanings: string[];
  examples: Example[];
  /**
   * Space-separated root letters, e.g. "ك ت ب" (Phase 0.9, thread 4). What the root means and its relatives
   * are in src/data/roots.json (shared/roots.ts). A word with no root has a `rootNote` instead.
   */
  root?: string;
  /** Why a word has no root, e.g. a loanword (repo-only: the Sheet import keeps it). */
  rootNote?: string;
  /**
   * Which letters of the headword are the root's, by position (shared/anatomy.ts letters), where the
   * automatic matching would get it wrong (repo-only). A doubled letter may stand for two root letters.
   */
  rootAt?: number[];
  /** Topic ids from src/data/topics.json. Empty: the word is only in the whole sea. */
  topics: string[];
  /** A pronunciation fix for the headword's audio (shared/audio.ts). Build-time only. */
  say?: Say;
  /** ISO date the word joined the dataset (2026-09-24 for the original set); drives Pearl of the Day cycles. */
  added: string;
  /**
   * An illustration (decision 5): the id of an entry in src/data/illustrations.json, which holds the
   * picture's source, credit, licence and alt text. Meant to be drawn faintly behind the card's text.
   */
  image?: string;
  /** Where the word comes from, or where it went. Required for words in the "borrowed" topic. */
  etymology?: Etymology;
  /** Native-speaker review state (docs/CONTENT.md). Absent means draft. */
  status?: 'draft' | 'reviewed';
  /**
   * Overrides the automatic syllables of the anatomy view (shared/anatomy.ts) where they're wrong:
   * beads in reading order, each with its letters as written and its sound, e.g. دُرْ dur, رَة rah.
   */
  syllables?: { ar: string; tr: string }[];
}

/** The heavy fields of a word, kept out of the first-paint bundle (src/lib/wordDetails.ts). */
export type WordDetailKey = 'examples' | 'etymology' | 'root' | 'rootNote' | 'rootAt' | 'syllables';

/** What first paint needs (lists, search, the schedule, topics); WORDS and WORD_BY_SLUG hold these. */
export type WordCore = Omit<Word, WordDetailKey>;

export interface Etymology {
  /** Original writing for Durar (decision 8), never copied from a dictionary. */
  text: string;
  /** The reference the claim rests on. */
  source: string;
}

export interface Topic {
  /** URL-safe id: /sea/<id>. */
  id: string;
  name: { en: string; ar: string };
  description: { en: string; ar: string };
  /** Position in the topic picker; "The whole sea" always comes first. */
  order: number;
  /** Optional cover: an illustration id from src/data/illustrations.json (topic pages, OG image). */
  cover?: string;
}

/**
 * A pronunciation fix for one headword or sentence's audio (shared/audio.ts, docs/CONTENT.md). At
 * most one of `ar` (a different spelling for the voice only, e.g. extra vowel marks) and `ipa` (the
 * exact sounds). `take` remakes the audio without changing the text: bump it when a file came out badly.
 * `ipaWords` gives single words of a sentence their exact sounds, the rest read as written: each key is
 * a word of the spoken text exactly as it stands there (say.ar, else ar, split at spaces), each value
 * its IPA (the owner, 12 Dec 2026: Zayd said the Gulf "galam" for الْقَلَمُ, and wrong vowels in ظَلِيلًا).
 */
export interface Say {
  ar?: string;
  ipa?: string;
  ipaWords?: Record<string, string>;
  take?: number;
}

/** A word's audio on img.durar.space: the headword's key, then one per example, in order. */
export interface WordAudio {
  word: string;
  examples: string[];
}

/** words.json?audio (shared/audio.ts, audioLookup): the voice's folder and each word's hashes, space-separated. */
export interface AudioLookup {
  dir: string;
  words: Record<string, string>;
}
