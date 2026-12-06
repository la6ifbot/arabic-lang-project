// Word page titles (Phase 0.9, decision 12), shared by the prerendered pages (scripts/prerender.mjs)
// and the live app (src/lib/router.ts), so a search engine sees the same title before and after the
// app starts. Kept apart from shared/wordPage.ts so the app's first-paint script stays small.

/**
 * The main English meaning as people search for it: the first gloss, without a leading article.
 * “the qanun, a plucked zither of Arabic music” → “Qanun”; “aubergine, eggplant” → “Aubergine”;
 * “traces of an abandoned encampment — the ruins…” → “Traces of an abandoned encampment”.
 */
export function searchTerm(meaning: string): string {
  const first = meaning
    .split(/[,;:(—–]/)[0]
    .trim()
    .replace(/^(a|an|the)\s+/i, '');
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/**
 * The few words whose main meaning doesn't start with a term anyone would search for: mostly where its
 * first comma separates two adjectives (“a large, flawless pearl” would give “Large”). Checked by eye
 * against all 497 words; tests/unit/wordPage.test.ts checks every slug here still exists.
 */
export const TERM: Record<string, string> = {
  durrah: 'Pearl', // a large, flawless pearl
  ishq: 'Passionate love', // passionate, consuming love
  dimah: 'Gentle rain', // a gentle, steady, lasting rain
  samum: 'Scorching desert wind', // a scorching, dusty desert wind
  qafr: 'Barren land', // a barren, empty land
  ubab: 'Surging sea', // the high, surging sea
  jawad: 'Steed', // a fine, swift horse; a steed
  khamsin: 'Khamsin', // the hot, dusty spring wind of Egypt and the Levant
  adhb: 'Fresh water', // fresh, not salty (of water)
  muallaqah: 'Pre-Islamic ode', // one of the celebrated pre-Islamic odes known as the Muʿallaqāt
};

/** The word's search term: its main meaning's first gloss (searchTerm), or its entry in TERM. */
export const wordTerm = (w: { slug: string; meanings: string[] }) => TERM[w.slug] ?? searchTerm(w.meanings[0]);

/** “Musk in Arabic: مِسْك (misk), meaning, pronunciation and how to write it | Durar”. */
export function wordTitle(w: { slug: string; ar: string; translit: string; meanings: string[] }): string {
  return `${wordTerm(w)} in Arabic: ${w.ar} (${w.translit}), meaning, pronunciation and how to write it | Durar`;
}
