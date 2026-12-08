import { useEffect, useId, useRef, useState } from 'react';
import { accountsMode } from '../account/backend';
import { HELP_SEEN_KEY } from '../account/storageKeys';
import { hasAuthCallback } from '../account/urlState';
import { emailSignupEnabled } from '../lib/flags';
import { offersFullscreen } from '../lib/fullscreen';
import { isNativeApp } from '../lib/nativeApp';
import { landingTopic, slugFromLocation } from '../lib/router';
import { useVoiceModule } from '../lib/voiceLoader';
import { openAbout, openSubscribe } from '../state/dialogs';
import { startTour } from '../state/tour';
import { useDurar } from '../state/store';

// Read at startup, before the site tidies the URL. An email or sign-in link landing never opens it,
// and a shared word (/word/<slug>) or topic (/sea/<topic>, whose introduction opens instead) is never
// covered: the “?” only glows, and the box waits.
const cameFromAuthLink = hasAuthCallback();
const cameFromLink = slugFromLocation() !== null || landingTopic !== null;

function seen() {
  try {
    return localStorage.getItem(HELP_SEEN_KEY) !== null;
  } catch {
    return true; // storage blocked: don't open it on every visit
  }
}

function markSeen() {
  try {
    localStorage.setItem(HELP_SEEN_KEY, '1');
  } catch {
    /* storage blocked */
  }
}

/**
 * “?” in the top-left corner: a small box with how to use the sea, the view settings (Text-only view,
 * Slow voice, Daily email: on phones this is their only place) and a way into “What is Durar?”.
 * On a first visit the short walk-through (src/ui/Tour.tsx) starts by itself once the sea is ready
 * (`ready`), in place of this box; after that, the box opens only from the “?”, and its “Show me
 * around” runs the walk-through again. Arriving on a shared word, the “?” glows gently instead,
 * until it is opened or a later visit starts the walk-through.
 */
export function HelpBox({ ready = false, textToggle = false }: { ready?: boolean; textToggle?: boolean }) {
  const [open, setOpen] = useState(false);
  const textMode = useDurar((s) => s.textMode);
  const setTextMode = useDurar((s) => s.setTextMode);
  const voice = useVoiceModule();
  const [hint, setHint] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const boxId = useId();
  const titleId = useId();

  useEffect(() => {
    // Not over a dialog or a linked word or topic: those visitors came for something else.
    if (!ready || seen() || document.body.dataset.modal || cameFromAuthLink) return;
    if (cameFromLink) {
      setHint(true);
      return;
    }
    markSeen();
    startTour();
  }, [ready]);

  useEffect(() => {
    if (!open) return;
    markSeen();
    setHint(false);
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.body.dataset.modal) return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="help">
      <button
        ref={button}
        type="button"
        className="help-btn"
        aria-expanded={open}
        aria-controls={boxId}
        aria-label="How it works and settings"
        data-hint={hint || undefined}
        onClick={() => setOpen((o) => !o)}
        data-testid="help-button"
      >
        <span aria-hidden="true">?</span>
      </button>
      <div ref={box} id={boxId} className="help-box" role="region" aria-labelledby={titleId} hidden={!open} data-testid="help-box">
        <h2 id={titleId} className="help-title">
          How it works
        </h2>
        <ul className="help-list">
          <li>
            <span className="help-key">Swipe right</span>
            <span className="help-kbd"> or press →</span> for the next word, like turning a page in an Arabic book.
          </li>
          <li>
            <span className="help-key">Swipe left</span>
            <span className="help-kbd"> or press ←</span> to go back to the previous word. The Previous button
            <span className="help-kbd"> and Backspace</span> do the same.
          </li>
          <li>
            <span className="help-key">Swipe up</span>
            <span className="help-kbd"> or press ↑</span> when you know the word. The pearl sinks into the deep and comes
            back later. Changed your mind? Tap Undo.
          </li>
          <li>
            Words you don’t mark simply come back on their own schedule.
          </li>
          {isNativeApp() ? (
            <li>
              <span className="help-key">Words to learn</span>: the book under the card gives one everyday word from
              each sentence, with its meaning.
            </li>
          ) : (
            <li>
              <span className="help-key">Hard words</span> in a sentence: the book under the card
              <span className="help-kbd"> or press W</span> gives their meanings.
            </li>
          )}
          <li>
            <span className="help-key">Tap a pearl</span> in the background to bring it forward.
          </li>
          <li>
            <span className="help-key">Tap the Arabic word</span>
            <span className="help-kbd"> or press L</span> to see its letters, one pearl at a time.
          </li>
          <li>
            <span className="help-key">Search</span> in Arabic or English, top right.<span className="help-kbd"> Press / to jump there.</span>
          </li>
          {offersFullscreen() && (
            <li>
              <span className="help-key">Full screen</span> with the button next to “?”<span className="help-kbd"> or press F</span>.
            </li>
          )}
          {accountsMode !== 'off' && (
            <li>
              <span className="help-key">Save</span> a word with the small pearl on its
              card<span className="help-kbd">, or press S</span>. Sign in to keep your
              pearls on every device.
            </li>
          )}
        </ul>
        {(textToggle || voice || emailSignupEnabled) && (
          <div className="help-settings" role="group" aria-label="Settings">
            {textToggle && (
              <button type="button" className="help-setting" aria-pressed={textMode} onClick={() => setTextMode(!textMode)} data-testid="menu-text-view">
                Text-only view
              </button>
            )}
            {voice && <voice.SlowToggle className="help-setting" testId="menu-slow-voice" />}
            {emailSignupEnabled && (
              <button
                type="button"
                className="help-setting"
                aria-haspopup="dialog"
                onClick={() => {
                  setOpen(false);
                  openSubscribe();
                }}
                data-testid="menu-daily-email"
              >
                Daily email
              </button>
            )}
          </div>
        )}
        <div className="help-links">
          <button
            type="button"
            className="help-about"
            onClick={() => {
              setOpen(false);
              startTour();
            }}
            data-testid="tour-open"
          >
            Show me around
          </button>
          <button
            type="button"
            className="help-about"
            onClick={() => {
              setOpen(false);
              openAbout();
            }}
            data-testid="about-open"
          >
            What is Durar?
          </button>
        </div>
      </div>
    </div>
  );
}
