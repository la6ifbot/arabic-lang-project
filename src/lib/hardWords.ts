// Where a card sentence's hard words (src/data/glosses.json) are, so the Hard words window can mark
// them. A gloss's `w` is the word as the sentence spells it, give or take short vowels, tatweel and
// the hamza on alif (the same comparison as tests/unit/glosses.test.ts). A match is widened to whole
// words, so a mark never splits a word's joined letters, and leaves out the punctuation around it.

const SKIP = /[ً-ْٰـ]/;
const PUNCT = /[.,،؛؟!?:;"«»()‎‏]/;
const fold = (c: string) => (c === 'أ' || c === 'إ' || c === 'آ' ? 'ا' : c);

export type Part = { text: string; hard: boolean };

/** The sentence in runs, the hard words' runs marked `hard`. */
export function markHardWords(sentence: string, words: string[]): Part[] {
  // The sentence without vowel marks, and where in the sentence each of its letters is.
  let plain = '';
  const from: number[] = [];
  for (let i = 0; i < sentence.length; i++) {
    if (SKIP.test(sentence[i])) continue;
    plain += fold(sentence[i]);
    from.push(i);
  }

  const hard = new Array<boolean>(sentence.length).fill(false);
  for (const w of words) {
    const target = [...w].filter((c) => !SKIP.test(c)).map(fold).join('');
    if (!target) continue;
    for (let at = plain.indexOf(target); at !== -1; at = plain.indexOf(target, at + target.length)) {
      let start = from[at];
      let end = from[at + target.length - 1] + 1;
      while (start > 0 && !/\s/.test(sentence[start - 1])) start--;
      while (end < sentence.length && !/\s/.test(sentence[end])) end++;
      while (start < end && PUNCT.test(sentence[start])) start++;
      while (end > start && PUNCT.test(sentence[end - 1])) end--;
      for (let i = start; i < end; i++) hard[i] = true;
    }
  }

  const parts: Part[] = [];
  for (let i = 0; i < sentence.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.hard === hard[i]) last.text += sentence[i];
    else parts.push({ text: sentence[i], hard: hard[i] });
  }
  return parts;
}
