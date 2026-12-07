// Rules for root families (Phase 0.9, decisions 18–21): the registry src/data/roots.json, and each word's
// root in words.json (`root` from the Sheet; `rootNote` and `rootAt` kept by the import). Used by
// `npm run validate:data` (run with tsx: it reads shared/ TypeScript). How to write them: docs/CONTENT.md.
import { anatomy } from '../../shared/anatomy.ts';
import { ROOT_LETTER_CODES, ROOT_SOURCES, rootId, rootLetters } from '../../shared/roots.ts';
import { ARABIC, HARAKAT, TRANSLIT } from './word-schema.mjs';

/**
 * Flipped by the last root batch: until then a word still waiting for its root, or a root still waiting
 * for its registry entry, is a warning (with a count); after it, an error.
 */
export const ROOTS_COMPLETE = false;

/**
 * The aim is 2–4 relatives. A root with no other well-known words (رَذَاذ, “drizzle”) lists fewer rather
 * than rare ones: allowed, counted in the stats as `thin` so each batch can name them.
 */
export const RELATIVES_MIN = 2;
export const RELATIVES_MAX = 4;
/** A root page needs this many entries (cards plus relatives), so there are no thin pages (decision 21). */
export const ROOT_PAGE_MIN = 3;
const NOTE_MAX = 160;
const ENTRY_FIELDS = ['letters', 'meaning', 'relatives', 'sources'];
const RELATIVE_FIELDS = ['ar', 'translit', 'meaning'];

const text = (v) => typeof v === 'string' && v.trim() !== '' && v.trim() === v;
/**
 * A word as spelled with its vowels, for telling words apart: ذَهَب “gold” and ذَهَبَ “he went” are two
 * words. Sukun, tatweel and spaces don't count.
 */
const spelled = (s) => s.replace(/[\u0652\u0640\s]/g, '');

/**
 * Whether a letter in a word can stand for a root letter: hamza on any seat; a weak letter as a long vowel,
 * the other weak letter, or a hamza (قَائِم, “standing”, from ق و م).
 */
function fits(base, rootLetter) {
  if (base === rootLetter) return true;
  if (rootLetter === 'ء') return 'ءأإآؤئا'.includes(base);
  if (rootLetter === 'و' || rootLetter === 'ي') return 'اىويءئؤ'.includes(base);
  return false;
}

/** Problems with one root string from words.json (`root`), or null. */
export function rootFormatError(root) {
  if (!text(root)) return 'root must be the root letters separated by spaces, like "ك ت ب"';
  if (!/^\S( \S){2,3}$/.test(root)) return 'root must be 3 or 4 letters separated by single spaces, like "ك ت ب"';
  const odd = rootLetters(root).filter((c) => !ROOT_LETTER_CODES[c]);
  if (odd.length) return `root has ${odd.map((c) => `"${c}"`).join(', ')}, which is not a root letter (write hamza as ء, a weak letter as و or ي)`;
  return null;
}

/**
 * Returns { errors, warnings, stats } for the registry and every word's root.
 * `complete` defaults to ROOTS_COMPLETE (injectable for tests).
 */
export function validateRoots(registry, words, { complete = ROOTS_COMPLETE } = {}) {
  const errors = [];
  const warnings = [];
  if (!Array.isArray(registry)) return { errors: ['roots.json must be an array'], warnings, stats: {} };

  // Cards per root (as written in words.json, hamza seats read as ء).
  const cards = new Map();
  for (const w of words) {
    if (w.root === undefined) continue;
    const e = rootFormatError(w.root);
    if (e) {
      errors.push(`${w.slug}: ${e}`);
      continue;
    }
    const key = rootLetters(w.root).join(' ');
    cards.set(key, [...(cards.get(key) ?? []), w]);
  }

  // The registry.
  const ids = [];
  const thin = [];
  const entries = new Map();
  registry.forEach((r, i) => {
    const at = `roots.json #${i} (${r?.letters ?? '?'})`;
    const err = (m) => errors.push(`${at}: ${m}`);
    if (!r || typeof r !== 'object' || Array.isArray(r)) return err('must be an object');
    for (const k of Object.keys(r)) if (!ENTRY_FIELDS.includes(k)) err(`unknown field "${k}"`);
    const fmt = rootFormatError(r.letters);
    if (fmt) return err(fmt.replace(/^root/, 'letters'));
    if (r.letters.includes('أ')) err('letters: write hamza as ء in the registry');
    const key = rootLetters(r.letters).join(' ');
    const id = rootId(key);
    if (entries.has(key)) err('the same root twice');
    if (i > 0 && id < ids[i - 1]) err(`entries must be sorted by address (/root/${id} comes before /root/${ids[i - 1]})`);
    ids.push(id);
    entries.set(key, r);

    if (!(r.meaning && text(r.meaning.en) && text(r.meaning.ar) && ARABIC.test(r.meaning.ar)))
      err('meaning must be { "en": "…", "ar": "…" }, written in our own words');
    if (!Array.isArray(r.sources) || r.sources.length === 0) err(`sources must list the dictionaries checked: ${ROOT_SOURCES.join(', ')}`);
    else for (const s of r.sources) if (!ROOT_SOURCES.includes(s)) err(`unknown source "${s}" (use ${ROOT_SOURCES.join(', ')})`);

    const familyCards = cards.get(key) ?? [];
    if (!familyCards.length) err('no card has this root: the registry is for the roots of Durar words');
    const rel = Array.isArray(r.relatives) ? r.relatives : [];
    if (!Array.isArray(r.relatives) || rel.length > RELATIVES_MAX)
      err(`relatives must list up to ${RELATIVES_MAX} well-known words from the root ([] if it has none)`);
    else if (rel.length < RELATIVES_MIN) thin.push(id);
    const seen = new Set(familyCards.map((w) => spelled(w.ar)));
    rel.forEach((x, j) => {
      const rat = (m) => err(`relative #${j} (${x?.ar ?? '?'}): ${m}`);
      if (!x || typeof x !== 'object') return rat('must be { "ar", "translit", "meaning" }');
      for (const k of Object.keys(x)) if (!RELATIVE_FIELDS.includes(k)) rat(`unknown field "${k}"`);
      if (!(text(x.ar) && ARABIC.test(x.ar) && HARAKAT.test(x.ar))) rat('ar must be the word in Arabic with its vowel marks');
      if (!TRANSLIT.test(x.translit ?? '')) rat('translit must follow the cards’ transliteration (ā ī ū, ḥ ṣ ḍ ṭ ẓ, ʿ ʾ)');
      if (!text(x.meaning)) rat('meaning must be a short English meaning');
      if (typeof x.ar !== 'string') return;
      const card = familyCards.find((w) => spelled(w.ar) === spelled(x.ar));
      if (card) rat(`is already a card (${card.slug}); cards with the root join the family by themselves`);
      else if (seen.has(spelled(x.ar))) rat('listed twice');
      seen.add(spelled(x.ar));
    });
  });

  // Every word: a root, or a reason it has none; the highlight override, if any.
  const pendingWords = [];
  for (const w of words) {
    const at = (m) => errors.push(`${w.slug}: ${m}`);
    if (w.rootNote !== undefined) {
      if (w.root !== undefined) at('rootNote is for a word with no root; this word has one');
      else if (!text(w.rootNote) || w.rootNote.length > NOTE_MAX) at(`rootNote must be a short reason the word has no root (up to ${NOTE_MAX} characters)`);
    } else if (w.root === undefined) pendingWords.push(w.slug);

    if (w.rootAt === undefined) continue;
    if (w.root === undefined || rootFormatError(w.root)) {
      at('rootAt needs a root');
      continue;
    }
    const letters = rootLetters(w.root);
    const a = anatomy(w);
    const at_ = w.rootAt;
    if (!Array.isArray(at_) || at_.length !== letters.length || !at_.every((n) => Number.isInteger(n) && n >= 0 && n < a.letters.length)) {
      at(`rootAt must list ${letters.length} letter positions in the headword (0 to ${a.letters.length - 1}), one per root letter`);
      continue;
    }
    at_.forEach((n, k) => {
      const prev = at_[k - 1];
      // A doubled letter (shadda) can stand for two root letters in a row: حُبّ is ح ب ب.
      if (k > 0 && !(n > prev || (n === prev && a.letters[n].doubled))) at(`rootAt must go forward through the word (position ${n} after ${prev})`);
      if (!fits(a.letters[n].base, letters[k])) at(`rootAt: letter ${n} is ${a.letters[n].base}, which can't stand for the root letter ${letters[k]}`);
    });
  }

  // Roots used by cards but missing from the registry.
  const pendingRoots = [...cards.keys()].filter((k) => !entries.has(k));
  const pending = (n, what) => `${n} ${what}`;
  if (pendingWords.length) {
    const m = `roots: ${pending(pendingWords.length, `word${pendingWords.length === 1 ? '' : 's'}`)} with neither a root nor a rootNote: ${pendingWords.slice(0, 12).join(', ')}${pendingWords.length > 12 ? '…' : ''}`;
    (complete ? errors : warnings).push(m);
  }
  if (pendingRoots.length) {
    const m = `roots: ${pending(pendingRoots.length, `root${pendingRoots.length === 1 ? '' : 's'}`)} used by cards and not in src/data/roots.json yet: ${pendingRoots.slice(0, 8).map((k) => `/root/${rootId(k)}`).join(', ')}${pendingRoots.length > 8 ? '…' : ''}`;
    (complete ? errors : warnings).push(m);
  }

  // Root pages: roots with enough entries (cards plus relatives).
  const pages = [...entries].filter(([k, r]) => (cards.get(k)?.length ?? 0) + (r.relatives?.length ?? 0) >= ROOT_PAGE_MIN).length;
  return {
    errors,
    warnings,
    stats: { registry: entries.size, roots: cards.size, pages, thin, pendingWords: pendingWords.length, pendingRoots: pendingRoots.length },
  };
}
