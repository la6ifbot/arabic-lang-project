import { create } from 'zustand';
import { IMAGE_ORIGIN } from '../../shared/site';
import { sentenceWordKey } from '../../shared/wordKey';
import { audioOf } from './audioKeys';
import { isNativeApp } from './nativeApp';
import { spreadTimes } from './readingTimes';

/**
 * Lives in the voice chunk (src/ui/Voice.tsx), which loads while the browser is idle (./voiceLoader).
 * Plays a word's or sentence's audio from img.durar.space (shared/audio.ts makes the files). Never
 * starts on its own: only a speaker button or P / Shift+P calls play(). Slow mode is the same file
 * at 0.75× with the pitch kept. While a voice plays, a `durar:voice` event lets background music dip.
 */
export type VoicePhase = 'idle' | 'loading' | 'playing' | 'failed';

interface VoiceState {
  /** The audio key the phase belongs to. */
  key: string | null;
  phase: VoicePhase;
  slow: boolean;
  /** Something has been played this visit: on phones the sentence speaker shows from then on. */
  played: boolean;
  /** For the live region: a new id makes the same text speak again. */
  said: { text: string; id: number };
}

const SLOW_KEY = 'durar.voice.slow';
const readSlow = () => {
  try {
    return localStorage.getItem(SLOW_KEY) === '1';
  } catch {
    return false;
  }
};

export const SLOW_RATE = 0.75;
export const useVoice = create<VoiceState>(() => ({ key: null, phase: 'idle', slow: readSlow(), played: false, said: { text: '', id: 0 } }));

const say = (text: string) => useVoice.setState((s) => ({ said: { text, id: s.said.id + 1 } }));

export function setSlow(slow: boolean) {
  useVoice.setState({ slow });
  // Switched while a word plays: the rest of it changes speed at once.
  if (current) current.playbackRate = slow ? SLOW_RATE : 1;
  try {
    localStorage.setItem(SLOW_KEY, slow ? '1' : '0');
  } catch {
    /* private mode: the choice lasts for this visit */
  }
}

export const audioUrl = (key: string) => `${IMAGE_ORIGIN}/${key}`;

/**
 * In the iPhone app a clip that has played is never rewound. On the owner's iPhone (9 Dec 2026) pressing a
 * speaker again sometimes made the voice lag: Safari's engine can hitch when a sound is rewound and
 * played again. So once a clip ends or is stopped, a fresh copy of it starts loading from the
 * browser's cache (the files are cached for a year), and the next press plays that copy from the
 * start, with no seek. The website still rewinds.
 */
const app = isNativeApp();

/** A few recent files stay loaded, so going back to a card plays at once. */
const cache = new Map<string, HTMLAudioElement>();
const CACHE_SIZE = 8;
let current: HTMLAudioElement | null = null;

function element(key: string): HTMLAudioElement {
  let a = cache.get(key);
  if (a && a.error) a = undefined; // a failed load is tried afresh
  if (!a) {
    a = new Audio();
    a.preload = 'auto';
    a.src = audioUrl(key);
    cache.set(key, a);
    for (const [k, old] of cache) {
      if (cache.size <= CACHE_SIZE) break;
      if (old !== current) cache.delete(k);
    }
  }
  return a;
}

/** Swaps a clip that has played for a fresh copy (app only, see `app`), and frees the old player. */
function renew(key: string, old: HTMLAudioElement) {
  old.onplaying = old.onended = old.onerror = null;
  if (cache.get(key) === old) cache.delete(key);
  old.removeAttribute('src');
  old.load();
  element(key);
}

const duck = (playing: boolean) => window.dispatchEvent(new CustomEvent('durar:voice', { detail: { playing } }));

/** A card's sentence: word `slug`'s example `ex`. */
export interface Sentence {
  slug: string;
  ex: number;
}

/**
 * The reading light (the owner, 9 Dec 2026), in the iPhone app only: while a card's sentence plays, a
 * `durar:reading` event names the word being read, `word` counted from 0 in the spoken text of `n`
 * words (-1: none, the sentence has ended). src/scene/CrispText.tsx lights it on the card. The
 * timings are Polly's, made with the audio (shared/audio.ts `wordTimes`).
 */
export interface ReadingDetail extends Sentence {
  n: number;
  word: number;
}

/** Lights each word a moment before it's heard, which reads as "on time". */
const LEAD_MS = 60;
/** The quiet at the end of a sentence's audio, left out when sharing time among its last words. */
const TAIL_MS = 300;
const timings = new Map<string, Promise<{ n: number; t: (number | null)[] } | null>>();

/**
 * A JSON file from the image host, or null. Inside the iPhone app it comes through iOS itself
 * (Capacitor's own HTTP), not the page's fetch: the page needs the host's CORS header, and CloudFront
 * keeps one copy of a file whatever the asker's origin, so a copy first fetched without an origin has
 * none and blocks the page (build 2612092120, 9 Dec 2026: no reading light). Elsewhere (the tests'
 * stand-in for the app) a plain fetch.
 */
async function getJson(url: string): Promise<unknown> {
  if (window.location.protocol === 'capacitor:') {
    try {
      const { CapacitorHttp } = await import('@capacitor/core');
      const r = await CapacitorHttp.get({ url, responseType: 'json' });
      if (r.status >= 200 && r.status < 300) return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    } catch {
      /* the page's own fetch below */
    }
  }
  const r = await fetch(url);
  return r.ok ? r.json() : null;
}

/** A sentence's word timings (`<hash>.words.json` beside its audio), or null without them. */
function wordStarts(key: string) {
  let p = timings.get(key);
  if (!p) {
    p = getJson(audioUrl(key.replace(/\.mp3$/, '.words.json')))
      .then((j: unknown) => {
        const v = j as { n?: unknown; t?: unknown } | null;
        return v && typeof v.n === 'number' && Array.isArray(v.t) ? { n: v.n, t: v.t as (number | null)[] } : null;
      })
      .catch(() => {
        timings.delete(key); // offline: tried again next time
        return null;
      });
    timings.set(key, p);
  }
  return p;
}

/** The clip the light follows: a sentence played again takes it over, and only it puts the light out. */
let lighting: HTMLAudioElement | null = null;

/** Follows `a` while it plays, telling the card which word is being read. */
function readAlong(a: HTMLAudioElement, key: string, sentence: Sentence) {
  void wordStarts(key).then((times) => {
    if (!times || current !== a) return;
    lighting = a;
    const { n, t } = times;
    let word = -1;
    const tell = (w: number) => {
      word = w;
      window.dispatchEvent(new CustomEvent<ReadingDetail>('durar:reading', { detail: { ...sentence, n, word: w } }));
    };
    // Words Polly gave no start get theirs from the time around them (./readingTimes), once the
    // audio's length is known; the last words end a little before it (the clip's closing silence).
    let starts: readonly (number | null)[] = t;
    let spread = false;
    const tick = () => {
      if (current !== a) {
        if (lighting === a) {
          lighting = null;
          if (word >= 0) tell(-1);
        }
        return;
      }
      if (!spread && Number.isFinite(a.duration) && a.duration > 0) {
        starts = spreadTimes(t, a.duration * 1000 - TAIL_MS);
        spread = true;
      }
      const ms = a.currentTime * 1000 + LEAD_MS;
      let w = -1;
      starts.forEach((s, i) => {
        if (s !== null && s <= ms) w = i;
      });
      if (w !== word && !a.paused) tell(w);
      requestAnimationFrame(tick);
    };
    tick();
  });
}

/** The lit words still to be said (`sayWords`), and whether one of them is playing. */
let queue: string[] = [];
let saying = false;

export function stop() {
  queue = [];
  saying = false;
  const a = current;
  if (!a) return;
  const { key } = useVoice.getState();
  current = null;
  a.onplaying = a.onended = a.onerror = null;
  a.pause();
  duck(false);
  useVoice.setState({ phase: 'idle', key: null });
  if (app && key) renew(key, a);
}

/**
 * Plays `key`; `what` names it for the live region ("the word دُرَّة"). Pressing the button that is
 * playing stops it. `sentence`: which card sentence it is, for the app's reading light. `slowly`: the
 * iPhone app's held speaker (the owner, 11 Dec 2026), which plays it at SLOW_RATE once, from the start,
 * even if it was playing; the app has no Slow voice setting, so its other plays are at normal speed.
 */
export function play(key: string, what: string, sentence?: Sentence, slowly = false) {
  const s = useVoice.getState();
  if (!slowly && s.key === key && (s.phase === 'playing' || s.phase === 'loading')) return stop();
  stop();
  let a = element(key);
  if (app && a.played.length) {
    renew(key, a);
    a = element(key);
  }
  current = a;
  useVoice.setState({ key, phase: 'loading', played: true });
  const failed = () => {
    if (current !== a) return;
    current = null;
    cache.delete(key);
    duck(false);
    useVoice.setState({ key, phase: 'failed' });
    say('Audio unavailable');
  };
  a.onplaying = () => {
    if (current !== a) return;
    useVoice.setState({ key, phase: 'playing' });
    duck(true);
  };
  a.onended = () => {
    if (current !== a) return;
    current = null;
    duck(false);
    useVoice.setState({ key: null, phase: 'idle' });
    if (app) renew(key, a);
    if (saying) sayNext();
  };
  a.onerror = failed;
  a.preservesPitch = true;
  const slow = app ? slowly : s.slow;
  const rate = slow ? SLOW_RATE : 1;
  // Only when it changes: on an iPhone setting the speed can make a short break in the sound.
  if (!app || a.playbackRate !== rate) a.defaultPlaybackRate = a.playbackRate = rate;
  if (!app) a.currentTime = 0;
  say(`Playing ${what}${slow ? ', slowly' : ''}`);
  a.play().catch(failed);
  if (app && sentence) readAlong(a, key, sentence);
}

function sayNext() {
  const [key, ...rest] = queue;
  if (!key) {
    saying = false;
    return;
  }
  play(key, 'the word');
  // play() stops what came before, and with it the queue.
  queue = rest;
  saying = true;
}

/**
 * The iPhone app: says the sentence words just lit by a tap, one after another when several are lit together.
 * Null (the light went out) stops a word still being said, but not a sentence or headword that is playing.
 * Each has its own recording (shared/audio.ts `sentenceWords`), made for the card's sentence, example 0.
 */
export function sayWords(slug: string, lit: { ex: number; ar: readonly number[] } | null) {
  if (!lit) {
    if (saying) stop();
    return;
  }
  const sentence = audioOf(slug)?.examples[0];
  if (!sentence || lit.ex !== 0) return;
  stop();
  queue = lit.ar.map((i) => sentenceWordKey(sentence, i));
  sayNext();
}

/** Loads the focused card's audio (headword and first sentence), so the first press plays at once. */
export function prefetchWord(slug: string) {
  const a = audioOf(slug);
  if (a) [a.word, ...a.examples.slice(0, 1)].forEach(element);
  if (app && a?.examples[0]) void wordStarts(a.examples[0]);
}

/** P / Shift+P: plays a word's headword or first sentence. */
export function playWord(slug: string, ar: string, sentence: boolean) {
  const a = audioOf(slug);
  const key = sentence ? a?.examples[0] : a?.word;
  if (key) play(key, sentence ? 'the example sentence' : `the word ${ar}`, sentence ? { slug, ex: 0 } : undefined);
}
