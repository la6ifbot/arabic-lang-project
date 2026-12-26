import { describe, expect, test } from 'vitest';
import words from '../../src/data/words.json';
import { fullWord } from '../../src/lib/wordDetails';
import { SENTENCE_RATE, VOICE, aloneText, sentenceWords, speech, speechSsml, timesKey, wordAudio, wordSpeech, wordTimes, type SpeechMark } from '../../shared/audio';
import { cost, sentenceWordJobs, speechJobs, spotCheck, timesJobs } from '../../scripts/voice.mjs';
import { spreadTimes } from '../../src/lib/readingTimes';
import { sayError, validateWords } from '../../scripts/lib/word-schema.mjs';
import { rowsToWords, wordsToRows } from '../../scripts/lib/sheet.mjs';
import topics from '../../src/data/topics.json';
import type { Word } from '../../src/types';

const WORDS = words as Word[];
const durrah = WORDS.find((w) => w.slug === 'durrah')!;

describe('audio keys (shared/audio.ts)', () => {
  test('are worked out from the text, in the chosen voice’s folder', () => {
    const a = wordAudio(durrah);
    expect(a.word).toMatch(new RegExp(`^audio/${VOICE.id}/[0-9a-f]{12}\\.mp3$`));
    expect(a.examples).toHaveLength(durrah.examples.length);
    expect(wordAudio(structuredClone(durrah))).toEqual(a);
  });

  test('change with the text, the override, a new take and the voice, and only then', () => {
    const k = speech(durrah).key;
    expect(speech({ ar: 'دُرَّةٌ' }).key).not.toBe(k);
    expect(speech({ ...durrah, say: { ar: 'دُرَّهْ' } }).key).not.toBe(k);
    expect(speech({ ...durrah, say: { take: 2 } }).key).not.toBe(k);
    expect(speech(durrah, { id: 'hala', name: 'Hala', engine: 'neural' }).key).not.toBe(k);
    expect(speech({ ...durrah, meanings: ['x'] } as Word).key).toBe(k);
  });

  test('the SSML reads Standard Arabic, escapes the text and uses the override', () => {
    expect(speechSsml({ ar: 'دُرَّة' }).ssml).toBe('<speak><lang xml:lang="arb">دُرَّة</lang></speak>');
    expect(speechSsml({ ar: 'a<b' }).ssml).toContain('a&lt;b');
    expect(speechSsml({ ar: 'دُرَّة', say: { ar: 'دُرّه' } }).ssml).toContain('>دُرّه<');
    expect(speechSsml({ ar: 'دُرَّة', say: { ipa: 'durra' } }).ssml).toContain('<phoneme alphabet="ipa" ph="durra">دُرَّة</phoneme>');
    expect(speechSsml({ ar: 'دُرَّة' }).chars).toBe(6);
  });

  test('sentences are read at 90%, headwords at the default rate', () => {
    const w = wordSpeech(durrah);
    expect(w.word.ssml).not.toContain('prosody');
    expect(w.examples[0].ssml).toContain(`<prosody rate="${SENTENCE_RATE}">`);
    expect(SENTENCE_RATE).toBe('90%');
  });

  test('every headword and every sentence has a file to make', () => {
    const jobs = speechJobs(WORDS);
    const keys = new Set(jobs.map((j) => j.key));
    for (const w of WORDS) {
      const a = wordAudio(w);
      expect(keys.has(a.word)).toBe(true);
      for (const k of a.examples) expect(keys.has(k)).toBe(true);
    }
    // The whole set stays far under the $5 check-in line (decision 1).
    expect(cost(jobs.reduce((n, j) => n + j.chars, 0), 'neural')).toBeLessThan(1);
  });
});

describe('word timings (the app lights the word being read)', () => {
  // durrah's first sentence, read from its vowelled copy: هَذِهِ الْقَصِيدَةُ دُرَّةُ الدِّيوَانْ.
  const sp = speech(durrah.examples[0], VOICE, SENTENCE_RATE);
  const words = [...sp.text.matchAll(/\S+/g)];
  /** Polly-style marks, with byte offsets counted in `input`, which holds the text at `at`. */
  const marks = (input: string, times: number[]): SpeechMark[] =>
    words.map((m, i) => {
      const start = Buffer.byteLength(input.slice(0, input.indexOf(sp.text) + m.index!));
      const value = m[0].replace(/[.،]$/, ''); // Polly leaves the full stop out of the word
      return { time: times[i], type: 'word', start, end: start + Buffer.byteLength(value), value };
    });

  test('sit beside each sentence’s audio, one file per sentence', () => {
    expect(timesKey(sp.key)).toBe(sp.key.replace('.mp3', '.words.json'));
    const jobs = timesJobs(WORDS);
    expect(jobs).toHaveLength(speechJobs(WORDS).filter((j) => j.what.startsWith('example')).length);
    expect(jobs.find((j) => j.slug === 'durrah' && j.what === 'example 1')!.key).toBe(timesKey(sp.key));
  });

  test('match Polly’s marks to the words, whether it counts bytes in the SSML or in the text', () => {
    expect(words).toHaveLength(4);
    expect(wordTimes(sp.ssml, sp.text, marks(sp.ssml, [6, 480, 1010, 1500]))).toEqual({ n: 4, t: [6, 480, 1010, 1500] });
    expect(wordTimes(sp.ssml, sp.text, marks(sp.text, [6, 480, 1010, 1500]))).toEqual({ n: 4, t: [6, 480, 1010, 1500] });
  });

  test('a word Polly gave no mark is null; a word it split keeps its first mark; other marks are ignored', () => {
    const m = marks(sp.ssml, [6, 480, 1010, 1500]);
    const split = { ...m[1], time: 700, start: m[1].start + 2, value: Buffer.from(sp.ssml).subarray(m[1].start + 2, m[1].end).toString() };
    const sentence = { time: 0, type: 'sentence', start: 0, end: 1, value: '<' };
    expect(wordTimes(sp.ssml, sp.text, [sentence, m[0], m[1], split, m[3]])).toEqual({ n: 4, t: [6, 480, null, 1500] });
  });

  test('in the app, words Polly said with the word before them share the time around them', () => {
    // As on the host: الْقَصِيدَةُ and الدِّيوَانْ had no mark of their own (said with the word before).
    expect(spreadTimes([25, null, 1065, null], 2000)).toEqual([25, 545, 1065, 1533]);
    expect(spreadTimes([25, null, null, 1523, 1773], 3000)).toEqual([25, 524, 1024, 1523, 1773]);
    expect(spreadTimes([null, 400, 900], 1500)).toEqual([200, 400, 900]);
    expect(spreadTimes([25, 480, 1010, 1500], 2000)).toEqual([25, 480, 1010, 1500]);
    // An end before the last known start (a short clip): the words after it start with it.
    expect(spreadTimes([25, 900, null], 500)).toEqual([25, 900, 900]);
  });

  test('marks that spell nothing are paired in order when the counts agree, else the sentence has no light', () => {
    const odd = marks(sp.ssml, [6, 480, 1010, 1500]).map((m) => ({ ...m, start: m.start + 1000, end: m.end + 1000 }));
    expect(wordTimes(sp.ssml, sp.text, odd)).toEqual({ n: 4, t: [6, 480, 1010, 1500] });
    expect(wordTimes(sp.ssml, sp.text, odd.slice(1))).toEqual({ n: 4, t: null });
    expect(wordTimes(sp.ssml, sp.text, [])).toEqual({ n: 4, t: null });
  });

  test('still match when one word has exact sounds of its own (say.ipaWords)', () => {
    const say = { ...durrah.examples[0].say, ipaWords: { 'دُرَّةُ': 'durratu' } };
    const fixed = speech({ ...durrah.examples[0], say }, VOICE, SENTENCE_RATE);
    // Polly counts bytes in the SSML, where the third word now sits inside its <phoneme>.
    const inSsml: SpeechMark[] = [];
    let at = fixed.ssml.indexOf('<lang');
    for (const [i, m] of words.entries()) {
      const value = m[0].replace(/[.،]$/, '');
      const pos = fixed.ssml.indexOf(value, at);
      at = pos + value.length;
      const start = Buffer.byteLength(fixed.ssml.slice(0, pos));
      inSsml.push({ time: [6, 480, 1010, 1500][i], type: 'word', start, end: start + Buffer.byteLength(value), value });
    }
    expect(wordTimes(fixed.ssml, fixed.text, inSsml)).toEqual({ n: 4, t: [6, 480, 1010, 1500] });
  });
});

describe('one word of a sentence with its exact sounds (say.ipaWords; the owner, 12 Dec 2026)', () => {
  const qalam = WORDS.find((w) => w.slug === 'qalam')!;
  const matrah = WORDS.find((w) => w.slug === 'matrah')!;

  test('only that word sits in a <phoneme>; the rest is read as written', () => {
    const { ssml } = speechSsml(qalam.examples[0], SENTENCE_RATE);
    expect(ssml).toBe(
      `<speak><lang xml:lang="arb"><prosody rate="${SENTENCE_RATE}"><phoneme alphabet="ipa" ph="ʔalqalamu">الْقَلَمُ</phoneme> أَمْضَى مِنَ السَّيْفْ.</prosody></lang></speak>`,
    );
    expect(speechSsml(matrah.examples[0]).ssml).toContain('<phoneme alphabet="ipa" ph="ðˤaliːlan">ظَلِيلًا</phoneme>');
  });

  test('gives the sentence a new file, and no other', () => {
    const { ipaWords, ...plain } = qalam.examples[0].say!;
    expect(ipaWords).toBeDefined();
    expect(speech({ ...qalam.examples[0], say: plain }).key).not.toBe(speech(qalam.examples[0]).key);
    expect(speechSsml({ ar: 'دُرَّة', say: {} }).ssml).toBe(speechSsml({ ar: 'دُرَّة' }).ssml);
  });

  test('the data check wants a word of the spoken text and IPA', () => {
    const say = { ar: 'الْقَلَمُ أَمْضَى', ipaWords: { 'الْقَلَمُ': 'ʔalqalamu' } };
    expect(sayError(say, 'القلم أمضى')).toBeNull();
    expect(sayError({ ...say, ipaWords: { 'القلم': 'ʔalqalamu' } }, 'القلم أمضى')).toMatch(/not a word of the text/);
    expect(sayError({ ...say, ipaWords: { 'الْقَلَمُ': '<x>' } }, 'القلم أمضى')).toMatch(/IPA text/);
    expect(sayError({ ...say, ipaWords: {} }, 'القلم أمضى')).toMatch(/ipaWords must be/);
    expect(sayError({ ipa: 'x', ipaWords: { 'ب': 'b' } }, 'ب')).toMatch(/not both/);
  });
});

describe('each word of a card’s sentence by itself (the app says a tapped word; the owner, 23 Dec 2026)', () => {
  test('a noun loses its case ending and punctuation; verbs and small words keep their vowels', () => {
    const cases = {
      'الْبِذْرَةَ': 'الْبِذْرَة', 'سَفِينَةٍ': 'سَفِينَة', 'صَبَاحٍ': 'صَبَاح', 'الْبَحْرُ': 'الْبَحْر', 'وَالْبَحْرِ': 'وَالْبَحْر', 'لِلْبَحْرِ': 'لِلْبَحْر', 'بِالْحُبِّ': 'بِالْحُبّ',
      'الدِّيوَانْ.': 'الدِّيوَانْ', 'الْتَقَطَ': 'الْتَقَطَ', 'كَانَ': 'كَانَ', 'هُوَ': 'هُوَ', 'فِي': 'فِي', 'مَرْسًى': 'مَرْسًى', 'لِكُلِّ': 'لِكُلّ', 'بَيْتِ': 'بَيْت', 'اسْتَيْقَظَتِ': 'اسْتَيْقَظَت', 'أَنْتِ': 'أَنْتِ', 'نَحْمِلُهُ': 'نَحْمِلُهُ', 'بَلَدِي،': 'بَلَدِي',
    };
    for (const [word, alone] of Object.entries(cases)) expect(aloneText(word)).toBe(alone);
  });

  test('sits beside the sentence’s audio, one for each word on the card, with its exact sounds', () => {
    const jobs = sentenceWordJobs(WORDS);
    expect(new Set(jobs.map((j) => j.key)).size).toBe(jobs.length);
    for (const w of WORDS) {
      const said = sentenceWords(w.examples[0]);
      expect(said, w.slug).toHaveLength(w.examples[0].ar.trim().split(/\s+/).length);
      for (const s of said) expect(s.text, w.slug).toMatch(/[ء-ي]/);
    }
    const sentence = wordAudio(durrah).examples[0];
    expect(sentenceWords(durrah.examples[0])[3].key).toBe(sentence.replace('.mp3', '.w1-3.mp3'));
    const rayhan = sentenceWords(WORDS.find((w) => w.slug === 'rayhan')!.examples[0]);
    expect(rayhan[1].ssml).toContain('ph="ˈd͡ʒaddiː"');
  });
});

describe('the spot-check list (decision 3)', () => {
  test('picks the headwords a voice is most likely to misread', () => {
    const list = spotCheck(WORDS);
    const why = (slug: string) => list.find((r) => r.slug === slug)?.why;
    expect(why('luulu')).toEqual(['hamza after the first letter']);
    expect(spotCheck([{ slug: 'x', ar: 'نَدًى', translit: 'nadā' }])[0].why).toEqual(['tanwīn', 'alif maqṣūra']);
    expect(why('dabaran')).toEqual(['shadda', 'al- (sun or moon letter)']);
    expect(why('mirah')).toContain('madda');
    expect(why('bahr')).toBeUndefined();
    expect(list.length).toBeGreaterThan(30);
    expect(list.length).toBeLessThan(120);
  });
});

describe('how a headword is written', () => {
  test('without its tanwīn, as it is said alone: غَضَى, not غَضًى (the owner, 26 Dec 2026)', () => {
    expect(WORDS.filter((w) => /[\u064B-\u064D]/.test(w.ar)).map((w) => w.ar)).toEqual([]);
  });
});

describe('the site’s audio lookup (words.json?audio)', () => {
  test('gives every word its audio keys, and the word details never carry the pronunciation fixes', async () => {
    const { audioOf } = await import('../../src/lib/audioKeys');
    for (const w of WORDS) {
      expect(audioOf(w.slug)).toEqual(wordAudio(w));
      const full = fullWord(w.slug)!;
      expect(full.say).toBeUndefined();
      for (const ex of full.examples) expect(ex.say).toBeUndefined();
    }
    expect(audioOf('no-such-word')).toBeUndefined();
  });
});

describe('pronunciation fixes in words.json', () => {
  test('accept a spelling, sounds or a new take', () => {
    expect(sayError(undefined)).toBeNull();
    expect(sayError({ ar: 'دُرَّهْ' })).toBeNull();
    expect(sayError({ ipa: 'durra' })).toBeNull();
    expect(sayError({ take: 2 })).toBeNull();
    expect(sayError({ ar: 'دُرَّهْ', take: 3 })).toBeNull();
  });

  test('reject anything else', () => {
    for (const bad of [{}, 'دُرَّة', { ar: 'durra' }, { ar: 'دُرَّة', ipa: 'durra' }, { ipa: 'a"b' }, { take: 1 }, { take: 2.5 }, { voice: 'x' }])
      expect(sayError(bad)).not.toBeNull();
  });

  test('the validator checks them on words and sentences, and refuses a hand-written audio field', () => {
    const one = (patch: (w: Word) => void) => {
      const list = structuredClone(WORDS);
      patch(list[0]);
      return validateWords(list, topics).errors;
    };
    expect(one(() => {})).toEqual([]);
    expect(one((w) => (w.say = { ar: 'دُرَّهْ' }))).toEqual([]);
    expect(one((w) => (w.say = { take: 0 }))).toHaveLength(1);
    expect(one((w) => (w.examples[0].say = { ipa: '<x>' }))).toHaveLength(1);
    expect(one((w) => Object.assign(w, { audio: 'x.mp3' }))).toHaveLength(1);
  });

  test('every sentence is read from a fully vowelled copy that adds only marks; a missing one is a warning', () => {
    const marks = /[ً-ْٰ]/g;
    for (const w of WORDS)
      for (const ex of w.examples) {
        expect(ex.say?.ar, `${w.slug}: ${ex.ar}`).toBeTruthy();
        // al-ʿayyūq keeps its doubled y spelled out, like its headword's fix.
        if (w.slug !== 'ayyuq') expect(ex.say!.ar!.replace(marks, ''), w.slug).toBe(ex.ar.replace(marks, ''));
      }
    const list = structuredClone(WORDS);
    delete list[0].examples[0].say;
    const { errors, warnings } = validateWords(list, topics);
    expect(errors).toEqual([]);
    expect(warnings.some((m: string) => m.includes('no fully vowelled say.ar'))).toBe(true);
  });

  test('survive a Sheet import while the sentence is unchanged', () => {
    const current = structuredClone(WORDS.slice(0, 3));
    current[0].say = { take: 2 };
    current[0].examples[0].say = { ar: 'هَذِهِ' };
    const rows = wordsToRows(current);
    const kept = rowsToWords(rows, current).words as Word[];
    expect(kept[0].say).toEqual({ take: 2 });
    expect(kept[0].examples[0].say).toEqual({ ar: 'هَذِهِ' });

    const edited = structuredClone(rows);
    edited[1][edited[0].indexOf('example_1_ar')] = 'جملة جديدة.';
    expect((rowsToWords(edited, current).words as Word[])[0].examples[0].say).toBeUndefined();
  });
});
