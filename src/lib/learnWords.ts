// Words to learn (the owner, 8 Dec 2026): in the iPhone app the book under the card gives one easy,
// everyday word from each of the card's sentences (src/data/learn.json, docs/IOS-APP.md), so learning
// feels easier rather than harder. The website keeps its hard words (glosses.json). The list loads
// only in the app, the first time it is needed.
import { useEffect, useState } from 'react';
import type { Gloss } from './wordDetails';

/**
 * A word to learn as the app gets it (vite.config.ts, learnWords), with a way to say it (the owner,
 * 9 Dec 2026): `tr`, the word in English letters, and `audio`, its recording's key.
 */
export interface LearnWord extends Gloss {
  tr: string;
  audio: string;
}

type Lists = Record<string, LearnWord[]>;
let lists: Lists | null = null;
let loading: Promise<Lists> | null = null;

/** Loads the list once; a failed load is retried. */
export function loadLearnWords(): Promise<Lists> {
  loading ??= import('../data/learn.json?app').then(
    (m) => (lists = m.default),
    (e: unknown) => {
      loading = null;
      throw e;
    },
  );
  return loading;
}

/** A word's words to learn, one per example sentence, once loaded; nothing when not `enabled`. */
export function useLearnWords(slug: string, enabled: boolean): LearnWord[] {
  const [, setLoaded] = useState(lists !== null);
  useEffect(() => {
    if (enabled && !lists) loadLearnWords().then(() => setLoaded(true), () => {});
  }, [enabled]);
  return enabled ? (lists?.[slug] ?? []) : [];
}
