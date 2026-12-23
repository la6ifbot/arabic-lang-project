import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { anatomy, countLabel, describe, joinSentence, positional, shapes, TATWEEL, type Form, type Letter } from '../../shared/anatomy';
import { hasCoarsePointer, letterHint, letterTapLearnt, noteLetterTap, takeTeach } from '../lib/anatomyTeach';
import { prefersReducedMotion } from '../lib/device';
import { pronounce } from '../lib/pronounce';
import { useVoiceModule, withVoice } from '../lib/voiceLoader';
import { fullWord } from '../lib/wordDetails';
import { headAnchor } from '../state/anchors';
import { closeAnatomy, useDialogs } from '../state/dialogs';
import { useDurar } from '../state/store';
import { Modal } from './Modal';
import './anatomy.css';
import { isNativeApp } from '../lib/nativeApp';
import { WordExtras } from './WordExtras';
import { useT, useUiDir, useUiLang } from '../lib/uiLang';

/** The iPhone app (read once at start, like src/scene/Runtime.tsx). */
const APP = isNativeApp();
/** What joins a letter's shape to its neighbours: tatweels, مـ ـمـ ـم, as a textbook writes them. Apple's text engine
 *  (the app, and Safari on the website) ignores a lone zero-width joiner, so every shape came out as the standalone one
 *  (the owner, 23 Dec 2026); a tatweel joins everywhere. The website too (the owner, 23 Dec 2026: "yes"). */
const JOIN = TATWEEL;
const syllableLabel = (n: number) => `${n} syllable${n === 1 ? '' : 's'}`;

/** A count in Arabic: حرف واحد, حرفان, 3 أحرف … 10 أحرف, 11 حرفًا (digits as in the app's other Arabic text). */
function arCount(n: number, [one, two, few, many]: readonly [string, string, string, string]): string {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`;
}
const AR_LETTERS = ['حرف واحد', 'حرفان', 'أحرف', 'حرفًا'] as const;
const AR_SYLLABLES = ['مقطع واحد', 'مقطعان', 'مقاطع', 'مقطعًا'] as const;
/** The letter table's notes (src/data/letters.json, English for the website), for the app in Arabic. */
const AR_NOTES: Record<string, string> = {
  'ل': 'قبل الألف تُكتب اللام والألف شكلًا واحدًا، لا، لكنهما حرفان.',
  'ء': 'الهمزة على السطر لا تتصل بشيء قبلها ولا بعدها.',
};

/**
 * The app's one line about the letters (the owner, 15 Dec 2026: "make it simple to understand"): the count, and
 * how they join in words that point at what the row shows, e.g. "6 letters. The gaps show where they don't
 * join." The website keeps the fuller sentence (joinSentence), with each letter's name.
 */
function lettersLine(a: ReturnType<typeof anatomy>, ar = false): string {
  const count = ar ? arCount(a.count, AR_LETTERS) : countLabel(a.count);
  const pairs = a.letters.filter((l, i) => a.letters[i + 1]?.word === l.word);
  if (!pairs.length) return `${count}.`;
  const breaks = pairs.filter((l) => !l.joinsNext).length;
  if (!breaks) return ar ? `${count}، كل الحروف متصلة.` : `${count}, all joined.`;
  if (breaks === pairs.length) return ar ? `${count}، كل الحروف منفصلة.` : `${count}, none joined.`;
  return ar ? `${count}. الفراغات تُظهر أين لا تتصل.` : `${count}. The gaps show where they don't join.`;
}

type Stage = 'threaded' | 'letters' | 'syllables';

/** The letters slide apart, then each eases into its standalone shape: slow, like the rest of the sea. */
const UNTHREAD_MS = 2600;
const RETHREAD_MS = 1500;
const FADE_MS = 400;
/** The reading guide: first pass this long after the letters settle (after the teaching one), then every GUIDE_EVERY_MS. */
const GUIDE_FIRST_MS = 6000;
const GUIDE_EVERY_MS = 9000;

const FORMS: { form: Form; label: string; ar: string }[] = [
  { form: 'alone', label: 'Alone', ar: 'منفصل' },
  { form: 'start', label: 'Start', ar: 'في البداية' },
  { form: 'middle', label: 'Middle', ar: 'في الوسط' },
  { form: 'end', label: 'End', ar: 'في النهاية' },
];

/** Where the headword is on screen: over the 3D card, or the text-only card's heading. */
function headwordY(): number | null {
  if (useDurar.getState().textMode || !headAnchor.visible) {
    const h = document.querySelector('.html-card .wd-ar');
    if (h) {
      const r = h.getBoundingClientRect();
      return r.top + r.height / 2;
    }
  }
  return headAnchor.visible ? headAnchor.y : null;
}

/** What sits before a letter in the row: nothing, a thread (it joins), a break, or a word gap. */
const gapBefore = (letters: Letter[], i: number) => {
  const prev = letters[i - 1];
  if (!prev) return undefined;
  if (prev.word !== letters[i].word) return 'word';
  return letters[i].joinsPrev ? 'thread' : 'break';
};

/**
 * The anatomy of a word (Phase 0.7, section G): the focused headword unthreads like a string of
 * pearls. Letters slide apart right to left on a thin thread that breaks after letters that never
 * join forward, each keeps its in-word shape and then eases into its standalone one. A letter tap
 * shows its name, sound and four shapes; “Syllables” groups the letters into beads with their
 * sounds. Closing threads the word back together.
 */
export default function Anatomy() {
  const slug = useDialogs((s) => s.anatomy) ?? '';
  const word = fullWord(slug);
  const a = useMemo(() => (word ? anatomy(word) : null), [word]);
  const reduced = useMemo(prefersReducedMotion, []);
  // Reduced motion: no slide, the letters simply fade in apart.
  const [stage, setStage] = useState<Stage>(() => (prefersReducedMotion() ? 'letters' : 'threaded'));
  const [closingNow, setClosingNow] = useState(false);
  const [settled, setSettled] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  // The app's tap ripple on the first letter (the owner, 15 Dec 2026: "the user should know that they can
  // press these letters. There's already glow but it's not enough"): until a letter has been tapped, ever.
  const [tapLearnt, setTapLearnt] = useState(() => !APP || letterTapLearnt());
  const [focusIdx, setFocusIdx] = useState(0);
  const [style, setStyle] = useState<CSSProperties>({});
  // The teaching animation (peek and glint) plays once the letters settle, the first few times only.
  const [teach, setTeach] = useState(false);
  // The reading guide: the same soft light passing along the letters, right to left, now and then
  // while the letters (not the syllables) are showing, so the reading direction keeps being shown.
  const [guide, setGuide] = useState(0);
  const [coarse, setCoarse] = useState(hasCoarsePointer);
  // The whole-word speaker (Phase 0.8, section D): the voice chunk, once the browser has loaded it.
  const voice = useVoiceModule();
  // The app in Arabic (the ع button; the owner, 23 Dec 2026: "I'm on Arabic language but they don't show Arabic"):
  // the window's words in Arabic, right to left. The website is always English (src/lib/uiLang.ts).
  const t = useT();
  const ar = useUiLang((s) => s.lang === 'ar');
  const uiDir = useUiDir();
  const closing = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const letterEls = useRef<(HTMLButtonElement | null)[]>([]);
  const titleId = useId();
  const descId = useId();
  const detailId = useId();

  useEffect(() => {
    if (!word) closeAnatomy();
  }, [word]);

  // Open over the headword: the row of letters lines up with the word on the card. In the iPhone app it
  // opens in the middle of the screen instead, always the same size (anatomy.css; the owner, 11 Dec 2026).
  useLayoutEffect(() => {
    if (APP) return;
    const p = panel.current;
    const r = row.current;
    if (!p || !r) return;
    const pr = p.getBoundingClientRect();
    const rr = r.getBoundingClientRect();
    const rowMid = rr.top - pr.top + rr.height / 2;
    const y = headwordY() ?? window.innerHeight * 0.36;
    const top = Math.max(12, Math.min(y - rowMid, window.innerHeight - pr.height - 12));
    setStyle({ marginTop: Math.round(top) });
  }, []);

  // Unthread a moment after the word appears in place.
  useEffect(() => {
    let raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => setStage('letters'))));
    const t = window.setTimeout(() => {
      setSettled(true);
      // Decided (and counted) only now, so a letter tapped while they spread out already counts.
      if (takeTeach(reduced)) setTeach(true);
    }, reduced ? FADE_MS : UNTHREAD_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [reduced]);

  const lettersShowing = settled && stage === 'letters' && !closingNow && !reduced;
  useEffect(() => {
    if (!lettersShowing || !a) return;
    // A pass takes a moment longer than the last letter's glint; the first waits past the teaching one.
    const pass = 900 + a.count * 120 + 200;
    let next = 0;
    let off = 0;
    const schedule = (delay: number) => {
      next = window.setTimeout(() => {
        setGuide((g) => g + 1);
        off = window.setTimeout(() => setGuide(0), pass);
        schedule(GUIDE_EVERY_MS);
      }, delay);
    };
    schedule(GUIDE_FIRST_MS);
    return () => {
      window.clearTimeout(next);
      window.clearTimeout(off);
      setGuide(0);
    };
  }, [lettersShowing, a]);

  // Focus goes back to where it was (Modal); after a tap or the L key that's the Letters button.
  useEffect(
    () => () => {
      window.setTimeout(() => {
        if (document.activeElement === document.body || !document.activeElement)
          document.querySelector<HTMLElement>('[data-visible="true"] [data-testid=anatomy-button], .html-card [data-testid=anatomy-button]')?.focus({ preventScroll: true });
      }, 0);
    },
    [],
  );

  /** Threads the word back together, then closes. */
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setSelected(null);
    setSettled(false);
    setClosingNow(true);
    if (!reduced) setStage('threaded');
    window.setTimeout(closeAnatomy, reduced ? FADE_MS : RETHREAD_MS);
  }, [reduced]);

  if (!word || !a) return null;

  const select = (i: number) => {
    setFocusIdx(i);
    // In the app a second tap on the open letter closes it, back to the calligraphy.
    setSelected(APP && selected === i ? null : i);
    if (teach) setTeach(false);
    setTapLearnt(true);
    noteLetterTap();
  };
  const onRowKey = (e: KeyboardEvent) => {
    // Right to left: ← is the next letter, → the one before.
    const last = a.count - 1;
    const fromRow = e.target === e.currentTarget;
    const i =
      fromRow && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        ? 0
        : e.key === 'ArrowLeft' ? Math.min(last, focusIdx + 1) : e.key === 'ArrowRight' ? Math.max(0, focusIdx - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
    if (i === null) return;
    e.preventDefault();
    select(i);
    letterEls.current[i]?.focus();
  };

  const sel = selected !== null ? a.letters[selected] : null;
  const sylls = stage === 'syllables';
  const play = pronounce.play;

  const steps = (
    <div className="anat-steps" {...uiDir}>
      <button type="button" className="anat-step" aria-pressed={!sylls} onClick={() => setStage('letters')} data-testid="anatomy-letters-step">
        {t('Letters', 'الحروف')}
      </button>
      <button type="button" className="anat-step" aria-pressed={sylls} onClick={() => setStage('syllables')} data-testid="anatomy-syllables-step">
        {t('Syllables', 'المقاطع')}
      </button>
      {voice && <voice.Speaker slug={slug} className="anat-speak" />}
    </div>
  );

  return (
    <Modal
      labelledBy={titleId}
      describedBy={descId}
      onClose={close}
      className="anat"
      backdropClassName="anat-backdrop"
      style={style}
    >
      <div
        ref={panel}
        className="anat-panel"
        data-testid="anatomy"
        data-stage={stage}
        data-settled={settled || undefined}
        data-reduced={reduced || undefined}
        data-closing={closingNow || undefined}
        data-teach={(teach && !closingNow) || undefined}
        data-guide={guide > 0 || undefined}
        // A finger taps and a mouse clicks: the hint follows whichever was used last.
        onPointerDown={(e) => setCoarse(e.pointerType !== 'mouse')}
        onKeyDown={(e) => {
          // P plays the word here too (the page's own shortcuts rest while a dialog is open).
          if ((e.key === 'p' || e.key === 'P') && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            withVoice((m) => m.playWord(slug, word.ar, false));
          }
        }}
        onClick={(e) => {
          // A tap on the open water around the word threads it back together.
          const t = e.target as HTMLElement;
          if (t === e.currentTarget || t.classList.contains('anat-stage') || t.classList.contains('anat-row')) close();
        }}
      >
        <h2 id={titleId} className="anat-title">
          <span lang="ar" dir="rtl">
            {word.ar}
          </span>
          {/* In the app the Letters · Syllables switch sits right below, so the title is the word alone. */}
          {!APP && (
            <>
              <span> · </span>
              <span>{sylls ? 'Syllables' : 'Letters'}</span>
            </>
          )}
        </h2>
        <p id={descId} className="anat-sr">
          {describe(a)}
        </p>
        <button type="button" className="modal-close" onClick={close} aria-label={t('Close', 'إغلاق')} data-testid="anatomy-close">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>

        {/* The app (the owner, 15 Dec 2026: "make it simple to understand"): choose Letters or Syllables
            first, at the top like an iPhone switch, and see it below; the website keeps them under the word. */}
        {APP && steps}

        <div className="anat-stage">
          <div
            ref={row}
            className="anat-row"
            role="group"
            aria-label={
              ar
                ? `${arCount(a.count, AR_LETTERS)}. استخدم مفاتيح الأسهم للتنقل بينها.`
                : `${countLabel(a.count)}. Use the arrow keys to move between them.`
            }
            dir="rtl"
            lang="ar"
            data-state={stage === 'threaded' ? 'threaded' : 'apart'}
            style={{ '--n': a.count + a.words - 1 } as CSSProperties}
            aria-hidden={sylls || undefined}
            inert={sylls || undefined}
            onKeyDown={onRowKey}
            tabIndex={-1}
            data-autofocus
            data-testid="anatomy-letters"
          >
            {a.letters.map((l, i) => (
              <button
                key={i}
                ref={(el) => {
                  letterEls.current[i] = el;
                }}
                type="button"
                className="anat-letter"
                data-gap={gapBefore(a.letters, i)}
                style={{ '--i': i } as CSSProperties}
                tabIndex={focusIdx === i ? 0 : -1}
                aria-pressed={selected === i}
                aria-controls={detailId}
                // The shape shown leads the name, so a voice user can say what they see (WCAG 2.5.3).
                aria-label={
                  ar
                    ? `${l.base + l.marks} ${l.info.name.ar}${l.doubled ? '، مشدّد' : ''}. اعرض أشكاله الأربعة.`
                    : `${l.base + l.marks} ${l.info.name.tr}${l.doubled ? ', doubled' : ''}. Show its four shapes.`
                }
                onClick={() => select(i)}
                onFocus={() => setFocusIdx(i)}
                data-testid="anatomy-letter"
              >
                <span className="anat-in" aria-hidden="true">
                  {positional(l, JOIN)}
                </span>
                <span className="anat-alone" aria-hidden="true">
                  {l.base + l.marks}
                </span>
                {l.doubled && <span className="anat-doubled" aria-hidden="true" data-label={t('doubled', 'مشدّد')} />}
                {i === 0 && !tapLearnt && !sel && <i className="anat-tap" aria-hidden="true" data-testid="anatomy-tap" />}
                {i === 0 && teach && (
                  <span className="anat-peek" aria-hidden="true" data-testid="anatomy-peek">
                    {l.base + l.marks}
                  </span>
                )}
              </button>
            ))}
          </div>

          <ol className="anat-beads" dir="rtl" aria-label={t('Syllables', 'المقاطع')} aria-hidden={!sylls || undefined} inert={!sylls || undefined} data-testid="anatomy-syllables">
            {a.syllables.map((s, i) => (
              <li key={i} className="anat-bead-item" data-word-start={(i > 0 && a.syllables[i - 1].word !== s.word) || undefined}>
                <span className="anat-bead" lang="ar">
                  {s.ar}
                </span>
                <span className="anat-bead-tr" dir="ltr">
                  {s.tr}
                </span>
                {play && (
                  <button type="button" className="anat-listen" onClick={() => play({ kind: 'syllable', slug, index: i, tr: s.tr })}>
                    {t('Listen', 'استمع')}
                    <span className="anat-sr"> {t('to', 'إلى')} {s.tr}</span>
                  </button>
                )}
              </li>
            ))}
          </ol>
        </div>

        {APP ? (
          // Two short lines, the same height in both views, so the calligraphy below never moves. Each
          // syllable's sound is already under its bead, so it isn't said again here (the owner, 15 Dec 2026).
          <div className="anat-caption" {...uiDir}>
            <p className="anat-count" data-testid="anatomy-count">
              {sylls ? (ar ? arCount(a.syllables.length, AR_SYLLABLES) : syllableLabel(a.syllables.length)) : lettersLine(a, ar)}
            </p>
            {sylls ? (
              <p className="anat-hint anat-hint-top">
                {a.syllables.length === 1
                  ? t('Said in one beat.', 'تُنطق دفعةً واحدة.')
                  : t('Each one is a beat of the word.', 'كل مقطع نبضة من نبضات الكلمة.')}
              </p>
            ) : (
              // The hint sits with the letters it is about, not over the calligraphy, where it read as if that
              // word's letters were to be tapped (the owner, 12 Dec 2026: "This line mixes and confuses the user").
              <p className="anat-hint anat-hint-top" data-testid="anatomy-hint">
                {sel ? t('Tap it again to go back.', 'اضغط عليه مرة أخرى للرجوع.') : t(letterHint(coarse), 'اضغط على حرف لترى أشكاله الأربعة.')}
              </p>
            )}
          </div>
        ) : (
          <>
            <p className="anat-count" data-testid="anatomy-count">
              {sylls ? a.syllables.map((s) => s.tr).join(' · ') : countLabel(a.count)}
            </p>
            <p className="anat-joins">{sylls ? syllableLabel(a.syllables.length) : joinSentence(a)}</p>
            {steps}
          </>
        )}

        {/* In the app the details box shows only with a letter's shapes, so it draws no second line above the
            calligraphy (the owner, 15 Dec 2026: "I don't like this double line"). */}
        <section id={detailId} className="anat-detail" aria-live="polite" hidden={sylls || (APP && !sel)} data-testid="anatomy-detail" {...uiDir}>
          {sel ? (
            <>
              <p className="anat-name">
                <span lang="ar" dir="rtl" className="anat-name-ar">
                  {sel.info.name.ar}
                </span>{' '}
                <span className="anat-name-tr">{sel.info.name.tr}</span>
              </p>
              {/* The sound is told with English words (“m”, as in “moon”), so the Arabic window leaves it out. */}
              {!ar && <p className="anat-sound">Sounds like {sel.info.sound}.</p>}
              <ul className="anat-shapes" aria-label={t('Its four shapes', 'أشكاله الأربعة')}>
                {FORMS.map(({ form, label, ar: arLabel }) => {
                  const shape = shapes(sel.info, JOIN)[form];
                  return (
                    <li key={form} data-here={sel.form === form || undefined}>
                      <span className="anat-shape" lang="ar" aria-hidden={!shape || undefined}>
                        {shape ?? '–'}
                      </span>
                      <span className="anat-shape-label">
                        {t(label, arLabel)}
                        {!shape && <span className="anat-sr">{t(': never written there', '، لا يُكتب هنا')}</span>}
                        {sel.form === form && <span className="anat-sr">{t(', its shape in this word', '، شكله في هذه الكلمة')}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="anat-note anat-here-note">
                {t('The lit shape is the one it takes in', 'الشكل المضيء هو شكله في')}{' '}
                <bdi lang="ar" className="anat-inline-ar">
                  {word.ar}
                </bdi>
                .
              </p>
              {sel.doubled && (
                <p className="anat-note">{t('Doubled: written once with a shadda (ّ), said twice.', 'مشدّد: يُكتب مرة واحدة بشدّة (ّ) ويُنطق مرتين.')}</p>
              )}
              {sel.info.final && <p className="anat-note">{t('Only ever written at the end of a word.', 'لا يُكتب إلا في آخر الكلمة.')}</p>}
              {sel.info.note && <p className="anat-note">{ar ? (AR_NOTES[sel.info.char] ?? sel.info.note) : sel.info.note}</p>}
              {play && (
                <button type="button" className="anat-listen" onClick={() => play({ kind: 'letter', char: sel.base })}>
                  {t('Listen', 'استمع')}
                </button>
              )}
            </>
          ) : APP ? null : (
            <p className="anat-hint" data-testid="anatomy-hint">
              {letterHint(coarse)}
            </p>
          )}
        </section>
        {/* The app fills the space below with the word's calligraphy, a game and its story (src/ui/WordExtras.tsx);
            kept mounted while a letter's shapes show, so a game in progress isn't lost. */}
        {APP && (
          <div hidden={(!!sel && !sylls) || undefined}>
            <WordExtras word={word} letters={a.letters} />
          </div>
        )}
      </div>
    </Modal>
  );
}
