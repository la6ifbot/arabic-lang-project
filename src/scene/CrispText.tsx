import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CARD_ASPECT, drawCard } from '../lib/cardTexture';
import { rectToQuad, type Pt } from '../lib/homography';
import { cancelIdle, whenIdle } from '../lib/idle';
import { isNativeApp } from '../lib/nativeApp';
import { cardLinks, litKey, loadSentenceLinks, readWord } from '../lib/sentenceLinks';
import type { ReadingDetail } from '../lib/voice';
import { fullWord } from '../lib/wordDetails';
import { crispText } from '../state/anchors';
import { gesture } from '../state/store';
import { BEND } from './cardMaterial';
import { CARD_H, CARD_W } from './layout';
import { focusedCard } from './PearlCard';

/** The sharp copy is drawn at the screen's real density, up to this. */
const MAX_DENSITY = 3;
/** How far across the card (each side of its centre) the copy is pinned: where the text is. */
const SPAN = 0.4;

const pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const state = { slug: '', height: 0, drawing: 0, shown: 0, lit: '' };
/** In the iPhone app: settled when the scene loads (like Runtime.tsx), so it can't change mid-visit. */
const APP = isNativeApp();

/** Draws the focused card's text into the sharp copy, `onScreenH` points tall at `density`. */
function draw(el: HTMLCanvasElement, slug: string, onScreenH: number, density: number, app: boolean) {
  const word = fullWord(slug);
  if (!word) return;
  const h = Math.min(4096, Math.round(onScreenH * density));
  el.height = h;
  el.width = Math.round(h * CARD_ASPECT);
  el.style.width = `${el.width / density}px`;
  el.style.height = `${h / density}px`;
  // In the app, its sentence words can be tapped: they're lit here, and their boxes kept for the tap.
  const lit = app && cardLinks.slug === slug ? cardLinks.lit : null;
  const words = app ? cardLinks.words : undefined;
  drawCard(el, word, undefined, app ? { words, lit } : undefined);
  if (app) {
    cardLinks.drawn = slug;
    // Mirrored for the tests: what's lit, and each word's centre as fractions of the card.
    el.dataset.lit = litKey(lit);
    el.dataset.words = cardLinks.words
      .map((w) => `${w.side}${w.ex}.${w.i}@${((w.x0 + w.x1) / 2).toFixed(3)},${((w.y0 + w.y1) / 2).toFixed(3)}`)
      .join(' ');
  }
  state.slug = slug;
  state.height = onScreenH;
  state.lit = litKey(lit);
}

/**
 * Sharp text on high-density phones (an iPhone's 3×, a Galaxy's 3.5×) without raising the whole 3D
 * scene's resolution: the scene renders at up to 2×, so the focused card's text, and only that, is
 * drawn again into a 2D canvas at the screen's real density (up to 3×), laid exactly over the card
 * with a perspective transform, and faded in once the card has settled while the 3D card's own copy
 * of its text fades out (its `uInk`). Off where the scene already renders at the screen's density.
 */
export function CrispText() {
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    if (APP) loadSentenceLinks().catch(() => {});
    // The reading light (src/lib/voice.ts): the word being read lights on its card, redrawn below.
    const onReading = (e: Event) => {
      const { slug, ex, n, word } = (e as CustomEvent<ReadingDetail>).detail;
      readWord(slug, fullWord(slug)?.examples ?? [], ex, n, word);
    };
    if (APP) window.addEventListener('durar:reading', onReading);
    return () => {
      window.removeEventListener('durar:reading', onReading);
      const el = crispText.el;
      if (el) el.style.opacity = '0';
      focusedCard.ink = 1;
      state.slug = '';
      cancelIdle(state.drawing);
    };
  }, []);

  useFrame(({ camera, size }, rawDt) => {
    const el = crispText.el;
    if (!el) return;
    const density = Math.min(window.devicePixelRatio || 1, MAX_DENSITY);
    // In the iPhone app (Lativ, 9 Dec 2026: "no blur at all") the sharp copy covers every card at rest,
    // even when the scene is drawn at the screen's own density: the 3D card's text is a picture the
    // phone resizes, which softens small letters. And it is drawn at the card's real size on screen,
    // zoom included and redrawn after small changes, so it is never stretched. The website keeps its rule.
    const app = APP;
    const active = app || density > gl.getPixelRatio() + 0.05;

    // The card's text band, projected: clockwise from top-left, slightly curved like the card.
    const x = (CARD_W / 2) * SPAN * 2;
    const z = -BEND * x * x;
    pts[0].set(-x, CARD_H / 2, z);
    pts[1].set(x, CARD_H / 2, z);
    pts[2].set(x, -CARD_H / 2, z);
    pts[3].set(-x, -CARD_H / 2, z);
    const quad = pts.map((p) => {
      p.applyMatrix4(focusedCard.matrix).project(camera);
      return [((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height] as Pt;
    }) as unknown as [Pt, Pt, Pt, Pt];
    const onScreenH = Math.hypot(quad[3][0] - quad[0][0], quad[3][1] - quad[0][1]) / (app ? 1 : Math.max(gesture.zoom, 1));

    // A word lit on another card goes out once that card has gone.
    if (cardLinks.lit && cardLinks.slug !== focusedCard.slug) cardLinks.lit = null;
    // In the app the sharp copy stays while a finger moves the card (it follows the card's place, tilt
    // and curve every frame): Lativ saw the text go blurry the moment a card was touched (9 Dec 2026).
    const still = app || Math.abs(gesture.dragPx) < 2;
    const settled = active && focusedCard.focus > 0.95 && focusedCard.opacity > 0.95 && still && !gesture.pinching;
    // (Re)draw for a new card, or when the card's size on screen has changed a lot (rotation, bars),
    // but not for the size changing under a moving finger.
    const resized = Math.abs(onScreenH - state.height) > state.height * (app ? 0.02 : 0.12) && !(app && gesture.dragging);
    if (settled && !state.drawing && (state.slug !== focusedCard.slug || resized)) {
      const slug = focusedCard.slug;
      state.drawing = whenIdle(() => {
        state.drawing = 0;
        if (focusedCard.slug === slug) draw(el, slug, onScreenH, density, app);
      });
    } else if (app && !state.drawing && state.slug === focusedCard.slug && state.lit !== litKey(cardLinks.slug === state.slug ? cardLinks.lit : null)) {
      // A tapped sentence word lights at once: drawn again now, not when the phone is next idle.
      draw(el, state.slug, state.height, density, app);
    }

    // Never shows one word's text over the next card, not even for a frame.
    if (state.slug !== focusedCard.slug) state.shown = 0;
    const ready = settled && state.slug === focusedCard.slug;
    const dt = Math.min(rawDt, 0.1);
    // Out quickly when the card moves (a swipe), in gently once it rests.
    state.shown += ((ready ? 1 : 0) - state.shown) * (1 - Math.exp(-dt * (ready ? 6 : 18)));
    if (state.shown < 0.01) state.shown = 0;
    if (state.shown > 0.99) state.shown = 1;
    focusedCard.ink = 1 - state.shown;

    const opacity = String(Math.round(state.shown * 100) / 100);
    if (el.style.opacity !== opacity) el.style.opacity = opacity;
    if (!state.shown || !state.height) return;
    const w = el.width / density;
    const h = el.height / density;
    const transform = rectToQuad({ x: w * (0.5 - SPAN), y: 0, w: w * SPAN * 2, h }, quad);
    if (el.style.transform !== transform) el.style.transform = transform;
  });
  return null;
}
