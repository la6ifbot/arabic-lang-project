/**
 * Fully vowelled Arabic in English letters, in the site's style (the headwords' `translit`): ḥ ṣ ḍ ṭ ẓ,
 * ʿ for ʿayn and ʾ for a hamza (none at the start of a word), kh sh th dh gh, ā ī ū, aw ay, a doubled
 * letter for shadda, ة as "ah", and "al " for the article without merging a sun letter ("al ṣināʿah").
 * Used for the iPhone app's Words to learn (the owner, 9 Dec 2026: a way to say each word); checked
 * against every headword's own spelling in tests/unit/translit.test.ts.
 */

const CONSONANTS: Record<string, string> = {
  ب: 'b',
  ت: 't',
  ث: 'th',
  ج: 'j',
  ح: 'ḥ',
  خ: 'kh',
  د: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sh',
  ص: 'ṣ',
  ض: 'ḍ',
  ط: 'ṭ',
  ظ: 'ẓ',
  ع: 'ʿ',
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
  ء: 'ʾ',
  أ: 'ʾ',
  إ: 'ʾ',
  ؤ: 'ʾ',
  ئ: 'ʾ',
};
const SHORT: Record<string, string> = { 'َ': 'a', 'ُ': 'u', 'ِ': 'i' };
const SHADDA = 'ّ';
const SUKUN = 'ْ';
const TANWIN = /[ً-ٍ]/;
const MARK = /[ً-ْٰ]/;

/**
 * One word (no spaces) in English letters. `construct`: the word is followed by an "al …" word it owns
 * (surrat al faras), so its ة is "at".
 */
function word(w: string, construct = false): string {
  let out = '';
  let i = 0;
  // The article: "al " (its alif is never a hamza), and a sun letter after it isn't doubled.
  let afterArticle = false;
  if (w.startsWith('ال') && w.length > 3) {
    out = 'al ';
    i = 2;
    afterArticle = true;
  }
  const marksAt = (at: number) => {
    let j = at + 1;
    let m = '';
    while (j < w.length && MARK.test(w[j])) m += w[j++];
    return { m, next: j };
  };
  const vowelIn = (m: string) => [...m].map((c) => SHORT[c] ?? '').join('');
  while (i < w.length) {
    const c = w[i];
    const { m, next } = marksAt(i);
    const last = next >= w.length;
    const ends = (s: string) => out.endsWith(s);
    if (c === 'ا') {
      // An alif: a long ā after a, else the seat of the next vowel. After tanwīn (ًا) it is silent:
      // aḥyānan, shukran; but a short word whose last root letter it is ends in ā (riḍā, ʿaṣā).
      const root = w.replace(/[ً-ْٰ]/g, '').replace(/^ال/, '').length - 1;
      if (i === 0 || out === 'al ') out += vowelIn(m) || 'a';
      else if (ends('an')) out = root <= 2 && !w.includes(SHADDA) ? out.slice(0, -2) + 'ā' : out;
      else if (ends('a')) out = out.slice(0, -1) + 'ā';
      else out += 'ā';
    } else if (c === 'آ') {
      out += i === 0 ? 'ā' : 'ʾā';
    } else if (c === 'ى') {
      if (ends('an')) out = out.slice(0, -2) + 'ā';
      else if (ends('a')) out = out.slice(0, -1) + 'ā';
      else out += 'ā';
    } else if (c === 'ة') {
      const sound = construct ? 't' : 'h';
      out += ends('a') || ends('ā') ? sound : 'a' + sound;
      out += vowelIn(m) && !last ? vowelIn(m) : '';
    } else if (c === 'ي' && m.includes(SHADDA) && last && ends('i')) {
      // The ending ِيّ (badawiyy) is said ī: badawī.
      out = out.slice(0, -1) + 'ī';
    } else if ((c === 'و' || c === 'ي') && !m.replace(SUKUN, '') && (ends(c === 'و' ? 'u' : 'i') || ends('a'))) {
      // و after u and ي after i are long vowels; after a (with or without sukūn) they are aw, ay.
      if (ends('a')) out += c === 'و' ? 'w' : 'y';
      else out = out.slice(0, -1) + (c === 'و' ? 'ū' : 'ī');
    } else if (CONSONANTS[c] !== undefined) {
      const hamzaAtStart = (c === 'أ' || c === 'إ') && (i === 0 || out === 'al ');
      const letter = hamzaAtStart ? '' : CONSONANTS[c];
      out += letter;
      if (m.includes(SHADDA) && !(afterArticle && out === 'al ' + letter)) out += letter;
      const v = vowelIn(m);
      // A hamza seat's own vowel: إ is i, أ at the start is a or u (as marked).
      out += v || (hamzaAtStart ? (c === 'إ' ? 'i' : 'a') : '');
      // Tanwīn: -an; a final ٍ ends a word that has lost its ī (وَادٍ, قَاضٍ), said and known as wādī, qāḍī.
      if (TANWIN.test(m)) out += m.includes('ً') ? 'an' : m.includes('ٍ') && last ? 'ī' : '';
    }
    // Anything else (a stray mark, punctuation) is left out.
    i = next;
  }
  return out;
}

/** A vowelled word or phrase in English letters. */
export function transliterate(ar: string): string {
  const words = ar.trim().split(/\s+/);
  // A word without the article before one with it owns it (an iḍāfa): its ة is said "t".
  return words.map((w, i) => word(w, !w.startsWith('ال') && (words[i + 1]?.startsWith('ال') ?? false))).join(' ');
}
