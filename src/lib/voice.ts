import { create } from 'zustand';
import { IMAGE_ORIGIN } from '../../shared/site';
import { audioOf } from './audioKeys';
import { isNativeApp } from './nativeApp';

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
 * In the iPhone app a clip that has played is never rewound. On Lativ's iPhone (9 Dec 2026) pressing a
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

export function stop() {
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
 * playing stops it.
 */
export function play(key: string, what: string) {
  const s = useVoice.getState();
  if (s.key === key && (s.phase === 'playing' || s.phase === 'loading')) return stop();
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
  };
  a.onerror = failed;
  a.preservesPitch = true;
  const rate = s.slow ? SLOW_RATE : 1;
  // Only when it changes: on an iPhone setting the speed can make a short break in the sound.
  if (!app || a.playbackRate !== rate) a.defaultPlaybackRate = a.playbackRate = rate;
  if (!app) a.currentTime = 0;
  say(`Playing ${what}${s.slow ? ', slowly' : ''}`);
  a.play().catch(failed);
}

/** Loads the focused card's audio (headword and first sentence), so the first press plays at once. */
export function prefetchWord(slug: string) {
  const a = audioOf(slug);
  if (a) [a.word, ...a.examples.slice(0, 1)].forEach(element);
}

/** P / Shift+P: plays a word's headword or first sentence. */
export function playWord(slug: string, ar: string, sentence: boolean) {
  const a = audioOf(slug);
  const key = sentence ? a?.examples[0] : a?.word;
  if (key) play(key, sentence ? 'the example sentence' : `the word ${ar}`);
}
