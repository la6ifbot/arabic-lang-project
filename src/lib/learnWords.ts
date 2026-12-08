// Words to learn (Lativ, 8 Dec 2026): in the iPhone app the book under the card gives one easy,
// everyday word from each of the card's sentences (src/data/learn.json, docs/IOS-APP.md), so learning
// feels easier rather than harder. The website keeps its hard words (glosses.json). The list loads
// only in the app, the first time it is needed.
import { useEffect, useState } from 'react';
import type { Gloss } from './wordDetails';

type Lists = Record<string, Gloss[]>;
let lists: Lists | null = null;
let loading: Promise<Lists> | null = null;

/** Loads the list once; a failed load is retried. */
export function loadLearnWords(): Promise<Lists> {
  loading ??= import('../data/learn.json').then(
    (m) => (lists = m.default as Lists),
    (e: unknown) => {
      loading = null;
      throw e;
    },
  );
  return loading;
}

/** A word's words to learn, one per example sentence, once loaded; nothing when not `enabled`. */
export function useLearnWords(slug: string, enabled: boolean): Gloss[] {
  const [, setLoaded] = useState(lists !== null);
  useEffect(() => {
    if (enabled && !lists) loadLearnWords().then(() => setLoaded(true), () => {});
  }, [enabled]);
  return enabled ? (lists?.[slug] ?? []) : [];
}
