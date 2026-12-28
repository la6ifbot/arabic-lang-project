import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { isNativeApp } from '../lib/nativeApp';
import { audioOf } from '../lib/audioKeys';
import { play, setSlow, useVoice, type Sentence } from '../lib/voice';
import { WORD_BY_SLUG } from '../lib/words';
import { speakAnchors } from '../state/anchors';

/** The iPhone app (read once at start, like src/scene/Runtime.tsx). */
const APP = isNativeApp();
/** How long a speaker is held before it plays slowly (the app only). */
const HOLD_MS = 420;

// The voice chunk: everything here loads while the browser is idle (src/lib/voiceLoader.ts), so
// first paint only carries the loader.
export { playWord, prefetchWord, sayWords, stop } from '../lib/voice';

/**
 * The speaker for a word's headword (`example` absent) or one of its sentences. `what` names the
 * sentence for the live region; the headword says itself ("the word دُرَّة").
 */
export function Speaker({ slug, example, what = 'the sentence', className }: { slug: string; example?: number; what?: string; className?: string }) {
  const a = audioOf(slug);
  if (example === undefined) return <SpeakButton audio={a?.word} what={`the word ${WORD_BY_SLUG.get(slug)?.ar ?? ''}`} kind="word" className={className} />;
  return <SpeakButton audio={a?.examples[example]} what={what} kind="sentence" className={className} sentence={{ slug, ex: example }} />;
}

/**
 * A speaker button for one headword or sentence (Phase 0.8, decision 4), or, in the iPhone app's Words
 * to learn, one word to learn (`learn`: a word's icon, no shortcut key).
 */
function SpeakButton({
  audio,
  what,
  kind,
  className = '',
  sentence,
}: {
  audio: string | undefined;
  what: string;
  kind: 'word' | 'sentence' | 'learn';
  className?: string;
  /** For a sentence: which card and example it is (the app's reading light). */
  sentence?: Sentence;
}) {
  const phase = useVoice((s) => (s.key === audio ? s.phase : 'idle'));
  // The iPhone app: press and hold to hear it slowly (the owner, 11 Dec 2026: Slow voice's place in the
  // "?" menu "doesnt make any sense"); a tap plays it at normal speed.
  const hold = useRef<{ timer: number; slow: boolean }>({ timer: 0, slow: false });
  if (!audio) return null;
  const label = `Play ${what}`;
  const endHold = () => window.clearTimeout(hold.current.timer);
  const keys = kind === 'word' ? 'P' : kind === 'sentence' ? 'Shift+P' : undefined;
  const sound = kind !== 'sentence';
  return (
    <span className={`speak speak-${kind} ${className}`} lang="en" dir="ltr">
      <button
        type="button"
        className="speak-btn"
        data-state={phase}
        aria-label={label}
        aria-keyshortcuts={keys}
        aria-busy={phase === 'loading' || undefined}
        title={APP ? `${label} (hold to hear it slowly)` : keys ? `${label} (${keys})` : label}
        onClick={() => {
          if (hold.current.slow) hold.current.slow = false;
          else play(audio, what, sentence);
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (!APP) return;
          hold.current.slow = false;
          endHold();
          hold.current.timer = window.setTimeout(() => {
            hold.current.slow = true;
            play(audio, what, sentence, true);
          }, HOLD_MS);
        }}
        onPointerUp={endHold}
        onPointerLeave={endHold}
        onPointerCancel={endHold}
        onContextMenu={(e) => APP && e.preventDefault()}
        data-testid={`speak-${kind}`}
      >
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <circle className="speak-ring" cx="16" cy="16" r="10.5" />
          <path className="speak-cone" d={sound ? 'M10.5 14h2.6l3.6-3v10l-3.6-3h-2.6z' : 'M9.5 14h2.4l3.4-2.8v9.6l-3.4-2.8h-2.4z'} />
          {sound ? (
            <>
              <path className="speak-wave speak-wave-1" d="M19 13.4a3.6 3.6 0 0 1 0 5.2" />
              <path className="speak-wave speak-wave-2" d="M21.2 11.4a6.6 6.6 0 0 1 0 9.2" />
            </>
          ) : (
            // A sentence: lines of text instead of sound waves.
            <>
              <path className="speak-wave speak-wave-1" d="M19 12.6h3.8M19 16h3.8" />
              <path className="speak-wave speak-wave-2" d="M19 19.4h2.4" />
            </>
          )}
        </svg>
      </button>
      {phase === 'failed' && (
        <span className="speak-error" data-testid="speak-error">
          Audio unavailable
        </span>
      )}
    </span>
  );
}

/** The speaker for a word to learn (the iPhone app's Words to learn): `audio` is its recording's key. */
export function LearnSpeaker({ audio, ar }: { audio: string; ar: string }) {
  return <SpeakButton audio={audio} what={`the word ${ar}`} kind="learn" className="learn-speak" />;
}

/** Slow voice: the same audio at 0.75×, remembered on this device. */
export function SlowToggle({
  className = 'mode-toggle slow-toggle',
  testId = 'slow-toggle',
  label = 'Slow voice',
}: {
  className?: string;
  testId?: string;
  /** The app's “?” menu can be in Arabic (src/lib/uiLang.ts). */
  label?: string;
}) {
  const slow = useVoice((s) => s.slow);
  return (
    <button
      type="button"
      className={className}
      aria-pressed={slow}
      title="Play word audio at three-quarter speed"
      onClick={() => setSlow(!slow)}
      data-testid={testId}
    >
      {label}
    </button>
  );
}

/**
 * “Listen” in the 3D card's button row: the word's speaker, then the example sentence's (on wide
 * screens always, on phones after the first play). The slow voice is a setting (the “?” menu, or
 * “Slow voice” bottom-left on wide screens), not a button here.
 */
export function Listen({ slug }: { slug: string }) {
  const played = useVoice((s) => s.played);
  // In the app the speakers are on the card, beside the text (CardSpeakers).
  if (APP || !audioOf(slug)) return null;
  return (
    <span className="listen" data-played={played || undefined}>
      <Speaker slug={slug} />
      <Speaker slug={slug} example={0} what="the example sentence" className="listen-sentence" />
    </span>
  );
}

/**
 * The iPhone app's speakers on the 3D card, beside the word and beside its sentence (the owner, 28 Dec 2026: "the
 * button to hear the word and the sentence to be placed next to each one of them"); src/scene/SaveAnchor.tsx
 * keeps them there.
 */
export function CardSpeakers({ slug }: { slug: string }) {
  return (
    <>
      <div className="speak-anchor" data-visible="false" ref={(el) => void (speakAnchors.word = el)}>
        <Speaker slug={slug} />
      </div>
      <div className="speak-anchor" data-visible="false" ref={(el) => void (speakAnchors.sentence = el)}>
        <Speaker slug={slug} example={0} what="the example sentence" />
      </div>
    </>
  );
}

/** Says what the voice is doing ("Playing the word دُرَّة", "Audio unavailable"), outside #root like the account status. */
export function VoiceStatus() {
  const { text, id } = useVoice((s) => s.said);
  return createPortal(
    <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="voice-status">
      <span key={id}>{text}</span>
    </div>,
    document.body,
  );
}
