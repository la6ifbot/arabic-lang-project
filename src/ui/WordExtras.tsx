// The iPhone app's letters window, below the letters (the owner, 12 Dec 2026: "fill something interesting and
// creative about the word"; of the ideas: calligraphy styles, "build the word", and the word's story,
// "presented in a hidden way"). Loaded with the window (src/ui/Anatomy.tsx), never at first paint.
//
// • The word in five calligraphy styles, changing slowly; swipe or tap a dot to change.
// • “Build the word”: its letters float scrambled as pearls; tap them in order, first letter first. A
//   wrong one shakes; the word grows, joined, as it is built; finished, it is read aloud and a shell
//   opens on its pearl: where the word comes from (102 words), or else its root's family.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Letter } from '../../shared/anatomy';
import { sameRoot, type RootEntry } from '../../shared/roots';
import amiriUrl from '../assets/fonts/calligraphy-amiri.woff2?url';
import rakkasUrl from '../assets/fonts/calligraphy-rakkas.woff2?url';
import reemKufiUrl from '../assets/fonts/calligraphy-reem-kufi.woff2?url';
import ROOTS from '../data/roots.json';
import { prefersReducedMotion } from '../lib/device';
import { navigate } from '../lib/router';
import { useT, useUiLang } from '../lib/uiLang';
import { withVoice } from '../lib/voiceLoader';
import { fullWord } from '../lib/wordDetails';
import { inApp, WORDS } from '../lib/words';
import { closeAnatomy } from '../state/dialogs';
import type { Word } from '../types';

/** The styles, in order. Naskh and Ruqʿa are the site's own faces; the others load with the window. */
const STYLES = [
  { family: '"Noto Naskh Arabic"', weight: 400, en: 'Naskh', ar: 'النَّسخ' },
  { family: '"Durar Amiri"', weight: 400, en: 'Amiri, a book Naskh', ar: 'الأميري' },
  { family: '"Aref Ruqaa"', weight: 700, en: 'Ruqʿa', ar: 'الرُّقعة' },
  { family: '"Durar Reem Kufi"', weight: 500, en: 'Kufi', ar: 'الكوفي' },
  { family: '"Durar Rakkas"', weight: 400, en: 'Rakkas', ar: 'رقّاص' },
] as const;
const FACES: [string, string][] = [
  ['Durar Amiri', amiriUrl],
  ['Durar Reem Kufi', reemKufiUrl],
  ['Durar Rakkas', rakkasUrl],
];
let fontsAdded = false;
function addCalligraphyFonts() {
  if (fontsAdded || typeof FontFace === 'undefined') return;
  fontsAdded = true;
  for (const [family, url] of FACES) {
    const face = new FontFace(family, `url(${url})`, { display: 'swap' });
    document.fonts.add(face);
    void face.load().catch(() => {});
  }
}

const ROOT_ENTRIES = ROOTS as RootEntry[];
const ZWJ = '‍';
/** The headword as built so far: its first `n` letters with their marks, joined on if the last joins on. */
function builtSoFar(letters: Letter[], n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += (i > 0 && letters[i].word !== letters[i - 1].word ? ' ' : '') + letters[i].base + letters[i].marks;
  return n > 0 && n < letters.length && letters[n - 1].joinsNext ? s + ZWJ : s;
}
const textOf = (l: Letter) => l.base + l.marks;

/** A shuffle of 0…n-1 that isn't the word's own order (when there's more than one letter). */
function scrambled(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let tries = 0; tries < 10; tries++) {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (n < 2 || a.some((v, i) => v !== i)) break;
  }
  return a;
}

function Calligraphy({ ar }: { ar: string }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const touched = useRef(0);
  const start = useRef<number | null>(null);
  useEffect(addCalligraphyFonts, []);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => {
      if (Date.now() - touched.current > 8000) setAt((i) => (i + 1) % STYLES.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, []);
  const go = (i: number) => {
    touched.current = Date.now();
    setAt((i + STYLES.length) % STYLES.length);
  };
  const style = STYLES[at];
  return (
    <div className="wx-cal" data-testid="word-calligraphy">
      {/* Its own part of the window, so it doesn't read as the letters to tap above it. */}
      <p className="wx-head">
        {t('In calligraphy', 'بالخط العربي')}
      </p>
      <div
        className="wx-cal-stage"
        onPointerDown={(e) => (start.current = e.clientX)}
        onPointerUp={(e) => {
          const dx = start.current === null ? 0 : e.clientX - start.current;
          start.current = null;
          if (Math.abs(dx) > 30) go(at + (dx < 0 ? 1 : -1));
        }}
      >
        {STYLES.map((s, i) => (
          <span
            key={s.en}
            className="wx-cal-word"
            lang="ar"
            dir="rtl"
            aria-hidden={i !== at || undefined}
            data-on={i === at || undefined}
            style={{ fontFamily: s.family, fontWeight: s.weight }}
          >
            {ar}
          </span>
        ))}
      </div>
      <p className="wx-cal-name" aria-live="polite">
        <span lang="ar">{style.ar}</span> · {style.en}
      </p>
      <div className="wx-dots" role="group" aria-label={t('Calligraphy styles', 'أنماط الخط')}>
        {STYLES.map((s, i) => (
          <button key={s.en} type="button" aria-label={s.en} aria-pressed={i === at} onClick={() => go(i)} />
        ))}
      </div>
    </div>
  );
}

/** What the shell opens on: the word's story, or else its root's family, or else its meaning. */
function Pearl({ word }: { word: Word }) {
  const t = useT();
  // The window keeps its size, so the story may start below its fold: bring it into view.
  const here = useRef<HTMLDivElement>(null);
  useEffect(() => here.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }), []);
  const ar = useUiLang((s) => s.lang === 'ar');
  const root = word.root ? ROOT_ENTRIES.find((r) => sameRoot(r.letters, word.root!)) : undefined;
  const family = useMemo(
    () =>
      word.root
        ? WORDS.filter((w) => w.slug !== word.slug && inApp(w.slug) && fullWord(w.slug)?.root && sameRoot(fullWord(w.slug)!.root!, word.root!))
        : [],
    [word],
  );
  const open = (slug: string) => {
    closeAnatomy();
    navigate(`/word/${slug}`);
  };
  if (word.etymology)
    return (
      <div ref={here} className="wx-story" data-testid="word-story">
        <h3>{t('Where it comes from', 'من أين جاءت')}</h3>
        <p>{word.etymology.text}</p>
        <p className="wx-source">{word.etymology.source}</p>
      </div>
    );
  if (word.root)
    return (
      <div ref={here} className="wx-story" data-testid="word-root">
        <h3>{t('Its root', 'جذرها')}</h3>
        <p className="wx-root-letters" lang="ar" dir="rtl">
          {word.root.split(/\s+/).join(' · ')}
        </p>
        {root && <p>{ar ? root.meaning.ar : root.meaning.en}</p>}
        {(family.length > 0 || (root?.relatives.length ?? 0) > 0) && (
          <ul className="wx-family">
            {family.map((w) => (
              <li key={w.slug}>
                <button type="button" onClick={() => open(w.slug)}>
                  <span lang="ar">{w.ar}</span> {w.meanings[0]}
                </button>
              </li>
            ))}
            {root?.relatives.map((r) => (
              <li key={r.ar}>
                <span lang="ar">{r.ar}</span> <em>{r.translit}</em> {r.meaning}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  return (
    <div ref={here} className="wx-story" data-testid="word-meaning">
      <h3>{t('Its meaning', 'معناها')}</h3>
      <p>{word.meanings[0]}</p>
    </div>
  );
}

function BuildWord({ word, letters, onLeave }: { word: Word; letters: Letter[]; onLeave: () => void }) {
  const t = useT();
  const [order, setOrder] = useState(() => scrambled(letters.length));
  const [used, setUsed] = useState<ReadonlySet<number>>(new Set());
  const [shake, setShake] = useState<number | null>(null);
  const [opened, setOpened] = useState(false);
  const n = used.size;
  const done = n === letters.length;
  useEffect(() => {
    if (!done) return;
    withVoice((m) => m.playWord(word.slug, word.ar, false));
    // A good moment to ask for a rating, if it's time (src/lib/reviewPrompt.ts).
    void import('../lib/reviewPrompt').then((m) => m.goodMoment('built'));
    const id = window.setTimeout(() => setOpened(true), prefersReducedMotion() ? 0 : 900);
    return () => window.clearTimeout(id);
  }, [done, word]);
  const tap = (i: number) => {
    if (done || used.has(i)) return;
    // Any pearl with the next letter's shape and marks will do (a word can have the same letter twice).
    if (textOf(letters[i]) === textOf(letters[n])) setUsed(new Set(used).add(i));
    else {
      setShake(i);
      window.setTimeout(() => setShake(null), 420);
    }
  };
  const again = () => {
    setOrder(scrambled(letters.length));
    setUsed(new Set());
    setOpened(false);
  };
  return (
    <div className="wx-build" data-testid="word-build" data-done={done || undefined}>
      <p className="wx-built" lang="ar" dir="rtl" aria-live="polite" data-testid="word-built">
        {builtSoFar(letters, n) || ' '}
      </p>
      {!done && (
        <div className="wx-pearls" dir="rtl">
          {order.map((i) => (
            <button
              key={i}
              type="button"
              className="wx-pearl"
              lang="ar"
              data-used={used.has(i) || undefined}
              data-shake={shake === i || undefined}
              aria-label={letters[i].info.name.tr}
              disabled={used.has(i)}
              onClick={() => tap(i)}
              data-testid="word-pearl"
            >
              {textOf(letters[i])}
            </button>
          ))}
        </div>
      )}
      {done && (
        <div className="wx-shell" data-open={opened || undefined} aria-hidden="true">
          <svg viewBox="0 0 80 60">
            <path className="wx-shell-bottom" d="M8 34 Q40 64 72 34 Z" />
            <circle className="wx-shell-pearl" cx="40" cy="33" r="8" />
            <g className="wx-shell-top">
              <path d="M8 34 Q40 2 72 34 Z" />
              <path className="wx-shell-ribs" d="M40 34 L40 12 M40 34 L26 15 M40 34 L54 15 M40 34 L16 22 M40 34 L64 22" />
            </g>
          </svg>
        </div>
      )}
      {opened && <Pearl word={word} />}
      <div className="wx-build-actions">
        {done && (
          <button type="button" className="anat-step" onClick={again}>
            {t('Again', 'مرة أخرى')}
          </button>
        )}
        <button type="button" className="anat-step" onClick={onLeave}>
          {t('Calligraphy', 'الخط')}
        </button>
      </div>
      {!done && <p className="wx-hint">{t('Tap the letters in order, from the first.', 'اضغط على الحروف بالترتيب، من الأول.')}</p>}
    </div>
  );
}

export function WordExtras({ word, letters }: { word: Word; letters: Letter[] }) {
  const t = useT();
  const [building, setBuilding] = useState(false);
  return (
    <div className="wx" data-testid="word-extras">
      {building ? (
        <BuildWord word={word} letters={letters} onLeave={() => setBuilding(false)} />
      ) : (
        <>
          <Calligraphy ar={word.ar} />
          <button type="button" className="anat-step wx-build-btn" onClick={() => setBuilding(true)} data-testid="word-build-open">
            {t('Build the word', 'ركّب الكلمة')}
          </button>
        </>
      )}
    </div>
  );
}
