import type { Word } from '../types';
import { FONT_AR, FONT_EN } from './fonts';
import { isNativeApp } from './nativeApp';
import type { LitWords, SentenceWord, Side } from './sentenceLinks';

/** Card proportions (width / height). Shared by the 3D mesh, the HTML fallback and exports. */
export const CARD_ASPECT = 0.7;

const INK = '#f4efe3';
const INK_SOFT = 'rgba(214, 232, 236, 0.78)';
const INK_FAINT = 'rgba(196, 222, 228, 0.52)';
const INK_TRANSLIT_APP = 'rgba(226, 240, 242, 0.92)';
/** A lit sentence word (the iPhone app's word links, src/lib/sentenceLinks.ts): pale gold on a soft gold band. */
const INK_LIT = '#ffe2a3';
const LIT_BAND = 'rgba(236, 196, 120, 0.26)';

/** Where the card's word is, as fractions of the card from its top left (filled in by drawCard). */
export interface CardHead {
  /** The band the transliteration and headword cover (a tap there unthreads the word). */
  top: number;
  bottom: number;
  /** The iPhone app: the middle of the speaker beside the word, and of the one beside its sentence's first line. */
  word?: { x: number; y: number };
  sentence?: { x: number; y: number };
}

/**
 * The iPhone app's speakers sit on the card, right of the word and of its sentence (the owner, 28 Dec 2026): how far a
 * speaker's middle is from the text, and the widest a word and a sentence line get to leave it room (card widths).
 */
const SPEAKER_GAP = 0.066;
const APP_WORD_W = 0.66;
const APP_SENTENCE_W = 0.68;

interface Line {
  text: string;
  font: string;
  color: string;
  size: number;
  rtl: boolean;
  gapBefore: number;
  /** A line of an example sentence: which example and side, and the sentence's number of its first word. */
  sentence?: { ex: number; side: Side; first: number };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function layoutBody(
  ctx: CanvasRenderingContext2D,
  word: Word,
  W: number,
  scale: number,
  maxExamples: number,
  exScale = 1,
): Line[] {
  const maxW = W * 0.8;
  const arabicW = isNativeApp() ? W * APP_SENTENCE_W : maxW;
  const out: Line[] = [];
  const push = (
    text: string,
    size: number,
    font: string,
    color: string,
    rtl: boolean,
    gapBefore: number,
    sentence?: { ex: number; side: Side },
  ) => {
    ctx.font = font.replace('{s}', `${size}px`);
    ctx.direction = rtl ? 'rtl' : 'ltr';
    let first = 0;
    wrap(ctx, text, sentence?.side === 'ar' ? arabicW : maxW).forEach((t, i) => {
      out.push({ text: t, font: ctx.font, color, size, rtl, gapBefore: i === 0 ? gapBefore : 0, sentence: sentence && { ...sentence, first } });
      first += t.split(' ').length;
    });
  };

  const s = (n: number) => Math.round(n * scale * (W / 900));
  const e = (n: number) => Math.round(n * scale * exScale * (W / 900));
  const [primary, ...secondary] = word.meanings;
  push(primary, s(50), `500 {s} ${FONT_EN}`, INK, false, 0);
  if (secondary.length) push(secondary.join('; '), s(36), `italic 500 {s} ${FONT_EN}`, INK_SOFT, false, s(10));

  word.examples.slice(0, maxExamples).forEach((ex, i) => {
    push(ex.ar, e(52), `400 {s} ${FONT_AR}`, INK, true, s(i === 0 ? 70 : 46), { ex: i, side: 'ar' });
    push(ex.en, e(33), `italic 500 {s} ${FONT_EN}`, INK_SOFT, false, e(12), { ex: i, side: 'en' });
    if (ex.source) push(`— ${ex.source}`, s(26), `500 {s} ${FONT_EN}`, INK_FAINT, false, s(4));
  });
  return out;
}

/** Width a centred line of text covers, ink overhangs included, measured from the centre out. */
function inkWidth(ctx: CanvasRenderingContext2D, text: string) {
  const m = ctx.measureText(text);
  return 2 * Math.max(m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.width / 2);
}

const blockHeight = (lines: Line[]) => lines.reduce((h, l) => h + l.gapBefore + l.size * 1.45, 0);

/** Where each word of a centred line sits (pixels, left to right on the canvas), its font and direction set. */
function wordSpans(ctx: CanvasRenderingContext2D, l: Line, cx: number) {
  const words = l.text.split(' ');
  const total = ctx.measureText(l.text).width;
  let before = 0;
  return words.map((w, k) => {
    const width = ctx.measureText(w).width;
    // Right to left for Arabic: the first word is at the right end.
    const x0 = l.rtl ? cx + total / 2 - before - width : cx - total / 2 + before;
    before = ctx.measureText(words.slice(0, k + 1).join(' ') + ' ').width;
    return { text: w, i: l.sentence!.first + k, x0, x1: x0 + width };
  });
}

/** A rounded band behind lit words (no `roundRect`: older iPhones lack it). */
function band(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const r = Math.min((y1 - y0) / 2, (x1 - x0) / 2);
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.arcTo(x1, y0, x1, y1, r);
  ctx.arcTo(x1, y1, x0, y1, r);
  ctx.arcTo(x0, y1, x0, y0, r);
  ctx.arcTo(x0, y0, x1, y0, r);
  ctx.closePath();
  ctx.fillStyle = LIT_BAND;
  ctx.fill();
}

/**
 * The iPhone app's word links: `words` receives the box of every example-sentence word as drawn, and
 * the words in `lit` are drawn lit (src/lib/sentenceLinks.ts). The website never passes these.
 */
export interface CardLinks {
  words?: SentenceWord[];
  lit?: LitWords | null;
}

/**
 * Draws a word card's text (no background — the shader paints the pearl body) onto a canvas.
 * Arabic is shaped by the browser's text engine (connected letterforms, diacritics) with
 * `direction = 'rtl'`, then uploaded as a texture so it takes part in the scene's lighting.
 * Returns the widest line's width as a fraction of the card width (how far a pinch can zoom).
 * `head`, when given, receives where the word is on the card. `links`: see CardLinks.
 */
export function drawCard(canvas: HTMLCanvasElement, word: Word, head?: CardHead, links?: CardLinks): number {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const u = W / 900;

  // Transliteration, letter-spaced like an engraved label. In the iPhone app (the owner, 9 Dec 2026) it was
  // too small to read and its fine italic strokes went soft on the 3D card (the card is a picture the
  // phone resizes a little), so there it is larger and brighter, and a hairline outline in its own colour
  // gives the thin strokes a little weight (only the 500 weight is loaded; a faked bold smudges).
  const app = isNativeApp();
  ctx.direction = 'ltr';
  ctx.font = `italic 500 ${Math.round((app ? 56 : 42) * u)}px ${FONT_EN}`;
  ctx.fillStyle = app ? INK_TRANSLIT_APP : INK_SOFT;
  ctx.letterSpacing = `${Math.round((app ? 2 : 3) * u)}px`;
  ctx.fillText(word.translit, W / 2, 150 * u);
  if (app) {
    ctx.strokeStyle = INK_TRANSLIT_APP;
    ctx.lineWidth = 1.1 * u;
    ctx.strokeText(word.translit, W / 2, 150 * u);
  }
  let widest = inkWidth(ctx, word.translit);
  ctx.letterSpacing = '0px';

  // Headword: largest size that fits the card width.
  ctx.direction = 'rtl';
  let size = 250 * u;
  ctx.font = `600 ${size}px ${FONT_AR}`;
  while (ctx.measureText(word.ar).width > W * (app ? APP_WORD_W : 0.76) && size > 90 * u) {
    size -= 6 * u;
    ctx.font = `600 ${size}px ${FONT_AR}`;
  }
  const headBase = 150 * u + size * 1.25;
  // A soft glow round the word; not in the iPhone app, where the owner wants no blur at all (9 Dec 2026).
  ctx.shadowColor = 'rgba(170, 235, 240, 0.35)';
  ctx.shadowBlur = app ? 0 : 24 * u;
  ctx.fillStyle = INK;
  ctx.fillText(word.ar, W / 2, headBase);
  widest = Math.max(widest, inkWidth(ctx, word.ar));
  ctx.shadowBlur = 0;
  if (head) {
    head.top = (100 * u) / H;
    head.bottom = Math.min(1, (headBase + size * 0.45) / H);
    if (app) head.word = { x: 0.5 + inkWidth(ctx, word.ar) / W / 2 + SPEAKER_GAP, y: (headBase - size * 0.2) / H };
  }

  // Ornament: a hairline with a small pearl. In the iPhone app (the owner, 9 Dec 2026) the line sat right
  // under deep letters (the kasra and yāʾ of هَجِير) and its pearl read as a letter's dot, so there it
  // starts clear of the headword's lowest mark and has no pearl. App only for now; the website keeps it.
  const inkBottom = headBase + ctx.measureText(word.ar).actualBoundingBoxDescent;
  const oy = app ? Math.max(headBase + 70 * u, inkBottom + 46 * u) : headBase + 70 * u;
  const grad = ctx.createLinearGradient(W * 0.3, 0, W * 0.7, 0);
  grad.addColorStop(0, 'rgba(220,240,240,0)');
  grad.addColorStop(0.5, 'rgba(220,240,240,0.55)');
  grad.addColorStop(1, 'rgba(220,240,240,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(W * 0.3, oy, W * 0.4, Math.max(1, 2 * u));
  if (!app) {
    ctx.beginPath();
    ctx.arc(W / 2, oy + u, 7 * u, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(240,250,250,0.85)';
    ctx.fill();
  }

  // Body: meanings + examples, shrunk (then trimmed) until it fits.
  const top = oy + 90 * u;
  const bottom = H - 110 * u;
  let lines: Line[] = [];
  let fit = { scale: 0.72, maxEx: 1 };
  // In the iPhone app only the first sentence, the one its speaker reads (the owner, 9 Dec 2026: "only keep
  // one ... the one which already has a sound"); it then grows into the room the others left.
  outer: for (let maxEx = app ? 1 : 3; maxEx >= 1; maxEx--) {
    for (let scale = 1; scale >= 0.72; scale -= 0.04) {
      lines = layoutBody(ctx, word, W, scale, maxEx);
      fit = { scale, maxEx };
      if (top + blockHeight(lines) <= bottom) break outer;
    }
  }
  // Then let the example sentence and its translation grow into whatever room is left.
  for (let exScale = 1.9; exScale > 1; exScale -= 0.05) {
    const grown = layoutBody(ctx, word, W, fit.scale, fit.maxEx, exScale);
    if (top + blockHeight(grown) <= bottom) {
      lines = grown;
      break;
    }
  }
  let y = top + Math.max(0, (bottom - top - blockHeight(lines)) * 0.28);
  if (links?.words) links.words.length = 0;
  for (const l of lines) {
    y += l.gapBefore + l.size * 1.45;
    ctx.font = l.font;
    ctx.direction = l.rtl ? 'rtl' : 'ltr';
    const base = y - l.size * 0.4;
    if (app && head && l.sentence?.side === 'ar' && !l.sentence.first) {
      head.sentence = { x: 0.5 + inkWidth(ctx, l.text) / W / 2 + SPEAKER_GAP, y: (base - l.size * 0.2) / H };
    }
    const sentence = links && l.sentence;
    const spans = sentence ? wordSpans(ctx, l, W / 2) : [];
    const litOnes = sentence && links.lit?.ex === sentence.ex ? links.lit[sentence.side] : [];
    const lit = spans.filter((s) => litOnes.includes(s.i));
    if (lit.length) {
      // One band per run of lit words, kept inside the line's own height.
      const m = ctx.measureText(l.text);
      const pad = l.size * 0.14;
      const top = Math.max(base - m.actualBoundingBoxAscent - pad, y - l.size * 1.45);
      const bottom = Math.min(base + m.actualBoundingBoxDescent + pad, y);
      const runs = [...lit].sort((a, b) => a.i - b.i).reduce<{ i: number; x0: number; x1: number }[]>((acc, s) => {
        const last = acc[acc.length - 1];
        if (last && s.i === last.i + 1) Object.assign(last, { i: s.i, x0: Math.min(last.x0, s.x0), x1: Math.max(last.x1, s.x1) });
        else acc.push({ i: s.i, x0: s.x0, x1: s.x1 });
        return acc;
      }, []);
      // Out to under half a space each side, so a band never reaches the next word.
      for (const r of runs) band(ctx, r.x0 - l.size * 0.11, top, r.x1 + l.size * 0.11, bottom);
    }
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, W / 2, base);
    ctx.fillStyle = INK_LIT;
    for (const s of lit) ctx.fillText(s.text, (s.x0 + s.x1) / 2, base);
    if (sentence && links.words) {
      // Each word's box: the line's height, and out to halfway across the spaces either side.
      const space = ctx.measureText(' ').width / 2;
      for (const s of spans) {
        links.words.push({
          ex: sentence.ex,
          side: sentence.side,
          i: s.i,
          x0: (s.x0 - space) / W,
          x1: (s.x1 + space) / W,
          y0: (y - l.size * 1.45 - l.gapBefore / 2) / H,
          y1: y / H,
        });
      }
    }
    widest = Math.max(widest, inkWidth(ctx, l.text));
  }
  return widest / W;
}

let texHeight = 1280;

/** Sizes card textures to the device: sharp on retina, frugal on phones. */
export function configureTextureSize(cardScreenHeightPx: number, dpr: number) {
  texHeight = Math.round(Math.min(1536, Math.max(960, cardScreenHeightPx * dpr)) / 16) * 16;
}

export const cardTextureHeight = () => texHeight;
