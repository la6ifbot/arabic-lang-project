import { createHash } from 'node:crypto';
import type { AudioLookup, Say, WordAudio } from '../src/types.js';
import { sentenceWordKey } from './wordKey.js';

export type { AudioLookup, Say, WordAudio };

/**
 * Word and sentence audio (Phase 0.8, decision 1). Amazon Polly reads each headword and each example
 * sentence once, in CI (scripts/voice.mjs), and the MP3s live on img.durar.space next to the card
 * images. Like the cards, each file's name is a hash of everything that shapes the sound (voice,
 * text, override), so the URL comes from the word's data alone, a changed word gets new audio, and
 * every file can be cached forever. Node-only (build, prerender, scripts): the browser gets the
 * finished keys through the word details chunk (vite.config.ts).
 */

/** The voice the owner picked by ear in the audition (13 Nov 2026; scripts/voice-audition.mjs). Changing it remakes all audio. */
export const VOICE = { id: 'zayd', name: 'Zayd', engine: 'neural' } as const satisfies Voice;
/**
 * False until the owner has picked the voice: CI then makes no audio (nothing is paid for in a voice that
 * may not be kept) and doesn't check for it. Set to true with the chosen VOICE.
 */
export const VOICE_PICKED = true;
/** Bump to remake every file under new names (e.g. after changing the SSML below). */
export const AUDIO_VERSION = 1;
export const AUDIO_REGION = 'eu-central-1';
/**
 * Sentences are read a little slower than Polly's default, which the owner found too quick to sound
 * natural (13 Nov 2026). Headwords keep the default rate (and so their files).
 */
export const SENTENCE_RATE = '90%';

export interface Voice {
  /** Folder on the host: audio/<id>/. */
  id: string;
  /** Polly's VoiceId. */
  name: string;
  engine: 'neural' | 'standard';
}

/** What scripts/voice.mjs has to make, and where it goes. */
export interface Speech {
  /** Object key on the image host, e.g. audio/zayd/1a2b3c4d5e6f.mp3 (48 bits of hash: plenty for a few thousand files). */
  key: string;
  /** What Polly reads (SSML). */
  ssml: string;
  /** Characters Polly bills (the text inside the tags). */
  chars: number;
  /** The text it reads (the vowelled `say.ar` when there is one). */
  text: string;
}

interface Spoken {
  ar: string;
  say?: Say;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The SSML for a headword or sentence. Hala and Zayd are Gulf Arabic voices that read Modern
 * Standard Arabic inside <lang xml:lang="arb">; for Zeina (Standard Arabic already) it changes nothing.
 */
export function speechSsml({ ar, say }: Spoken, rate?: string): { ssml: string; chars: number; text: string } {
  const text = say?.ar ?? ar;
  const sounds = say?.ipaWords;
  const spoken = say?.ipa
    ? `<phoneme alphabet="ipa" ph="${esc(say.ipa)}">${esc(text)}</phoneme>`
    : sounds
      ? text
          .split(/(\s+)/)
          .map((w) => (sounds[w] ? `<phoneme alphabet="ipa" ph="${esc(sounds[w])}">${esc(w)}</phoneme>` : esc(w)))
          .join('')
      : esc(text);
  const inner = rate ? `<prosody rate="${rate}">${spoken}</prosody>` : spoken;
  return { ssml: `<speak><lang xml:lang="arb">${inner}</lang></speak>`, chars: text.length, text };
}

export function speech(item: Spoken, voice: Voice = VOICE, rate?: string): Speech {
  const { ssml, chars, text } = speechSsml(item, rate);
  const hash = createHash('sha256')
    .update(JSON.stringify([AUDIO_VERSION, voice.id, voice.engine, ssml, item.say?.take ?? 0]))
    .digest('hex')
    .slice(0, 12);
  return { key: `audio/${voice.id}/${hash}.mp3`, ssml, chars, text };
}

/**
 * When each word of a sentence starts in its audio (the owner, 9 Dec 2026: in the iPhone app the word
 * being read lights up). Made from Polly's word "speech marks" for the very SSML the audio was made
 * from, and kept beside it on the host: `<hash>.words.json` next to `<hash>.mp3`.
 */
export const timesKey = (audioKey: string) => audioKey.replace(/\.mp3$/, '.words.json');

/** One of Polly's word speech marks: `start`/`end` are byte offsets in the input. */
export interface SpeechMark {
  time: number;
  type: string;
  start: number;
  end: number;
  value: string;
}

/**
 * The file's content: `n`, the number of words in the spoken text (split at spaces, like the card),
 * and `t`, each word's start in milliseconds, null where Polly marked none: it says a word starting
 * with the article together with the word before it, one mark for both (the app shares out the time,
 * src/lib/readingTimes.ts). `t` is null when the marks couldn't be matched to the words, so the
 * sentence plays without the light.
 */
export interface WordTimes {
  n: number;
  t: (number | null)[] | null;
}

/** Where each word of `text` sits in `input` (byte ranges), found in order after `from`; null if one isn't there. */
function wordsIn(input: string, text: string, from: number): { from: number; to: number }[] | null {
  const out: { from: number; to: number }[] = [];
  let at = from;
  for (const [word] of text.matchAll(/\S+/g)) {
    const w = esc(word);
    const i = input.indexOf(w, at);
    if (i < 0) return null;
    out.push({ from: Buffer.byteLength(input.slice(0, i)), to: Buffer.byteLength(input.slice(0, i + w.length)) });
    at = i + w.length;
  }
  return out;
}

/**
 * Matches Polly's word marks to the words of `text` (the spoken text inside `ssml`, where single words
 * may sit in a <phoneme> of their own: say.ipaWords). Each mark's bytes must spell its word in the SSML,
 * or in the text alone (whichever Polly counted in); failing both, marks and words are paired in order
 * when there are as many of each.
 */
export function wordTimes(ssml: string, text: string, marks: SpeechMark[]): WordTimes {
  const said = marks.filter((m) => m.type === 'word');
  const n = [...text.matchAll(/\S+/g)].length;
  const spoken = esc(text);
  for (const [input, words] of [
    [ssml, wordsIn(ssml, text, Math.max(0, ssml.indexOf('<lang')))],
    [spoken, wordsIn(spoken, text, 0)],
  ] as const) {
    if (!words) continue;
    const bytes = Buffer.from(input);
    if (!said.length || !said.every((m) => bytes.subarray(m.start, m.end).toString() === m.value)) continue;
    const t: (number | null)[] = words.map(() => null);
    for (const m of said) {
      const i = words.findIndex((w) => m.start >= w.from && m.start < w.to);
      if (i >= 0 && t[i] === null) t[i] = m.time;
    }
    return { n, t };
  }
  return { n, t: said.length === n ? said.map((m) => m.time) : null };
}

/**
 * A sentence's word as it is said by itself: no punctuation, and without the ending it has only inside a
 * sentence (الْبِذْرَةَ → الْبِذْرَة, صَبَاحٍ → صَبَاح, بَيْتِ → بَيْت, اسْتَيْقَظَتِ → اسْتَيْقَظَت). Only where that is sure: after ة, a
 * tanwīn, a noun with the article (الْتَـ starts a verb, as in الْتَقَى), and a final kasra in a word of three letters
 * or more (not أَنْتِ). Other verbs and small words keep their vowels (كَانَ، هُوَ). A shadda stays, on either side of the vowel.
 */
export function aloneText(word: string): string {
  const w = word.replace(/[^\u0621-\u0652\u0670\u0671]/g, '');
  const drop = (vowels: string) => w.replace(new RegExp(`[${vowels}](\u0651?)$`), '$1');
  const letters = w.replace(/[^\u0621-\u064A]/g, '').length;
  if (/ة[\u064B-\u0650]$/.test(w)) return drop('\u064B-\u0650');
  if (/^(?:[وف]َ)?(?:[بك][َِ])?(?:ال|لِل)/.test(w) && !/^(?:[وف]َ)?الْتَ/.test(w)) return drop('\u064C-\u0650');
  if (letters >= 3 && w !== 'أَنْتِ') return drop('\u064C\u064D\u0650');
  return drop('\u064C\u064D');
}

/** Each word of a sentence, read by itself at a headword's pace, with its exact sounds if it has any (say.ipaWords). */
export function sentenceWords(ex: Spoken, voice: Voice = VOICE): Speech[] {
  const { key, text } = speech(ex, voice, SENTENCE_RATE);
  return text
    .trim()
    .split(/\s+/)
    .map((w, i) => {
      const ipa = ex.say?.ipaWords?.[w];
      return { key: sentenceWordKey(key, i), ...speechSsml({ ar: aloneText(w), ...(ipa ? { say: { ipa } } : {}) }) };
    });
}

interface AudioWord extends Spoken {
  examples: Spoken[];
}

export const wordSpeech = (w: AudioWord, voice: Voice = VOICE) => ({
  word: speech(w, voice),
  examples: w.examples.map((ex) => speech(ex, voice, SENTENCE_RATE)),
});

/**
 * What the site gets (words.json?audio): the voice's folder, and per word its hashes, headword first,
 * then each example, space-separated. Compact on purpose: it loads on every visit.
 */
export function audioLookup(words: AudioWord[], voice: Voice = VOICE): AudioLookup {
  const hash = (key: string) => key.slice(key.lastIndexOf('/') + 1, -'.mp3'.length);
  return {
    dir: `audio/${voice.id}/`,
    words: Object.fromEntries(
      words.map((w) => {
        const a = wordAudio(w, voice);
        return [(w as AudioWord & { slug: string }).slug, [a.word, ...a.examples].map(hash).join(' ')];
      }),
    ),
  };
}

/** The keys the site plays for a word. */
export function wordAudio(w: AudioWord, voice: Voice = VOICE): WordAudio {
  const s = wordSpeech(w, voice);
  return { word: s.word.key, examples: s.examples.map((e) => e.key) };
}
