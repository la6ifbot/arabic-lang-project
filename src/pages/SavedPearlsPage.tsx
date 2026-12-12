import { useEffect, useMemo, useRef, useState } from 'react';
import { accountsMode } from '../account/backend';
import { openAuth, removePearl, restorePearl, useAccount } from '../account/store';
import { linkHandler } from '../lib/router';
import { WORD_BY_SLUG } from '../lib/words';
import { useDurar } from '../state/store';
import type { WordCore } from '../types';
import { PageShell } from './PageShell';

const UNDO_MS = 7000;

/**
 * My Pearls in the iPhone app (the owner, 9 Dec 2026: “simplify the account page… just make it as the saved
 * pearls”): only the words you saved, newest first, each opening its card, with a ✕ to let one go (and
 * Undo). No progress (“in the deep”, “still learning”), sorting or topics. The website keeps its fuller
 * page (LibraryPage.tsx); “Reset my progress” stays in the account menu.
 */
export default function SavedPearlsPage() {
  const status = useAccount((s) => s.status);
  const saved = useAccount((s) => s.saved);
  const savedLoaded = useAccount((s) => s.savedLoaded);
  const [undo, setUndo] = useState<{ word: WordCore; savedAt: string; id: number } | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const signedIn = status === 'signed-in';

  useEffect(() => {
    if (!undo) return;
    undoButton.current?.focus();
    const t = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(t);
  }, [undo]);

  // Words that no longer exist in the dataset (renamed, retired) are skipped quietly.
  const pearls = useMemo(
    () =>
      Object.entries(signedIn ? saved : {})
        .flatMap(([slug, at]) => {
          const word = WORD_BY_SLUG.get(slug);
          return word ? [{ word, at }] : [];
        })
        .sort((a, b) => b.at.localeCompare(a.at)),
    [saved, signedIn],
  );

  const remove = async (word: WordCore) => {
    const savedAt = await removePearl(word.slug);
    if (savedAt) setUndo({ word, savedAt, id: Date.now() });
  };

  // Back to the sea as it was: the chosen topic, or the focused word in the whole sea.
  const { topic, order } = useDurar.getState();
  const backTo = topic ? `/sea/${topic}` : `/word/${order[0]}`;
  const loading = status === 'loading' || (signedIn && !savedLoaded);

  let body: React.ReactNode;
  if (loading) {
    body = (
      <ul className="lib-grid" aria-busy="true" aria-label="Loading your pearls">
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="lib-skeleton" />
        ))}
      </ul>
    );
  } else if (!signedIn) {
    body = (
      <div className="lib-empty" data-testid="library-signed-out">
        <p className="lib-empty-lead">Your saved pearls live here.</p>
        <p>Sign in to keep the words you love, on any device.</p>
        {accountsMode !== 'off' && (
          <button type="button" className="btn btn-primary" onClick={() => openAuth('signin')}>
            Sign in
          </button>
        )}
      </div>
    );
  } else if (pearls.length === 0) {
    body = (
      <div className="lib-empty" data-testid="library-empty-saved">
        <p className="lib-empty-lead">No saved pearls yet.</p>
        <p>Tap the small pearl on a card to keep its word here.</p>
        <a className="btn btn-primary" href={backTo} onClick={linkHandler(backTo)}>
          Back to the sea
        </a>
      </div>
    );
  } else {
    body = (
      <>
        <p className="lib-count" data-testid="library-count">
          {pearls.length} {pearls.length === 1 ? 'pearl' : 'pearls'} saved
        </p>
        <ul className="lib-grid lib-grid-saved" data-testid="library-list" aria-label="Your saved pearls">
          {pearls.map(({ word }) => (
            <li key={word.slug} className="lib-pearl" data-saved>
              <a className="lib-link" href={`/word/${word.slug}`} onClick={linkHandler(`/word/${word.slug}`)} data-slug={word.slug}>
                <span className="lib-ar" lang="ar" dir="rtl">
                  {word.ar}
                </span>
                <span className="lib-tr">{word.translit}</span>
                <span className="lib-en">{word.meanings[0]}</span>
              </a>
              <button
                type="button"
                className="lib-remove"
                onClick={() => void remove(word)}
                aria-label={`Remove ${word.ar} (${word.translit}) from My Pearls`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M7 7l10 10M17 7 7 17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <PageShell back={backTo}>
      <h1 className="page-title">
        <span className="page-title-ar" lang="ar" dir="rtl">
          دُرَرِي
        </span>
        My Pearls
      </h1>
      {body}
      {undo && (
        <div className="undo-bar" key={undo.id}>
          <p>
            Removed{' '}
            <span lang="ar" dir="rtl">
              {undo.word.ar}
            </span>
            .
          </p>
          <button
            ref={undoButton}
            type="button"
            className="link-btn"
            onClick={() => {
              void restorePearl(undo.word.slug, undo.savedAt);
              setUndo(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
    </PageShell>
  );
}
