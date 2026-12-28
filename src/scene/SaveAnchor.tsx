import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { cardZone, cornerAnchor, headAnchor, reportAnchor, saveAnchor, speakAnchors, wordTap } from '../state/anchors';
import { gesture } from '../state/store';
import { CARD_H, CARD_W } from './layout';
import { focusedCard } from './PearlCard';

const below = new THREE.Vector3();
const head = new THREE.Vector3();
const headTop = new THREE.Vector3();
const headBottom = new THREE.Vector3();
const corner = new THREE.Vector3();
const onCard = new THREE.Vector3();
/** How far in from the card's top and right edges the app's save pearl sits (world units: about 26 points on a phone). */
const CORNER_INSET = 0.17;
let lastRowBottom = '';
const CORNERS = [
  [-CARD_W / 2, CARD_H / 2],
  [CARD_W / 2, CARD_H / 2],
  [CARD_W / 2, -CARD_H / 2],
  [-CARD_W / 2, -CARD_H / 2],
] as const;

/**
 * Pins the focused card's button row to the middle of the card's bottom edge every frame (the row
 * hangs just below it, never over the text), and fades it while the card is in motion (swiping,
 * surfacing) so it never floats detached from its pearl. Works from the card's live pose, so it
 * stays right on tall, narrow screens, on rotation and when the browser bars come and go.
 */
export function SaveAnchor() {
  useFrame(({ camera, size }) => {
    const el = saveAnchor.el;
    if (!el) return;
    below.set(0, -CARD_H / 2, 0).applyMatrix4(focusedCard.matrix).project(camera);
    // Whole pixels, written only on change: the row drifts with its pearl but doesn't shimmer.
    // Kept on screen (above the swipe controls) when a pinched-up card runs past the edges.
    const half = cardZone.rowWidth / 2 + 6;
    const x = Math.min(size.width - half, Math.max(half, Math.round(((below.x + 1) / 2) * size.width)));
    const maxY = cardZone.ready ? cardZone.bottom : size.height - 120;
    const y = Math.min(maxY, Math.round(((1 - below.y) / 2) * size.height));
    const settled = focusedCard.focus > 0.6 && focusedCard.opacity > 0.6 && Math.abs(gesture.dragPx) < 12;
    const transform = `translate3d(${x}px, ${y}px, 0)`;
    if (el.style.transform !== transform) el.style.transform = transform;
    // Where the row ends, for the iPhone app's note under it (“Marked known · …”, src/ui/ProgressNote.tsx):
    // it sat a fixed distance above the screen's foot and covered the row once the card sat low (the owner,
    // 11 Dec 2026). The row hangs 8 px below the anchor (styles.css).
    const rowBottom = `${y + 8 + cardZone.rowHeight}px`;
    if (rowBottom !== lastRowBottom) {
      lastRowBottom = rowBottom;
      document.documentElement.style.setProperty('--row-bottom', rowBottom);
    }
    if ((el.dataset.visible === 'true') !== settled) el.dataset.visible = String(settled);

    // The headword's centre, for the anatomy layer (mirrored for tests as data-head).
    const band = focusedCard.head;
    head.set(0, CARD_H / 2 - ((band.top + band.bottom) / 2) * CARD_H, 0).applyMatrix4(focusedCard.matrix).project(camera);
    const hx = Math.round(((head.x + 1) / 2) * size.width);
    const hy = Math.round(((1 - head.y) / 2) * size.height);
    Object.assign(headAnchor, { x: hx, y: hy, visible: settled });
    // The card's box on screen (left, top, right, bottom), mirrored for the layout tests as data-card.
    const xs: number[] = [];
    const ys: number[] = [];
    for (const [cx, cy] of CORNERS) {
      corner.set(cx, cy, 0).applyMatrix4(focusedCard.matrix).project(camera);
      xs.push(((corner.x + 1) / 2) * size.width);
      ys.push(((1 - corner.y) / 2) * size.height);
    }
    const [l, t, r, b] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const box = `${Math.round(l)},${Math.round(t)},${Math.round(r)},${Math.round(b)}`;
    if (el.dataset.card !== box) el.dataset.card = box;
    const mirror = `${hx},${hy}`;
    if (el.dataset.head !== mirror) el.dataset.head = mirror;
    // The band the transliteration and headword cover, top and bottom on screen (data-head-band), for
    // the iPhone app's walk-through, which frames the whole word with it (src/ui/Tour.tsx).
    headBottom.set(0, CARD_H / 2 - band.bottom * CARD_H, 0).applyMatrix4(focusedCard.matrix).project(camera);
    headTop.set(0, CARD_H / 2 - band.top * CARD_H, 0).applyMatrix4(focusedCard.matrix).project(camera);
    const bandEdges = `${Math.round(((1 - headTop.y) / 2) * size.height)},${Math.round(((1 - headBottom.y) / 2) * size.height)}`;
    if (el.dataset.headBand !== bandEdges) el.dataset.headBand = bandEdges;

    /** Keeps an element at a point of the card (world units from its middle), faded like the row. */
    const pinAt = (pin: HTMLElement | null, px: number, py: number) => {
      if (!pin) return;
      onCard.set(px, py, 0).applyMatrix4(focusedCard.matrix).project(camera);
      const at = `translate3d(${Math.round(((onCard.x + 1) / 2) * size.width)}px, ${Math.round(((1 - onCard.y) / 2) * size.height)}px, 0)`;
      if (pin.style.transform !== at) pin.style.transform = at;
      if ((pin.dataset.visible === 'true') !== settled) pin.dataset.visible = String(settled);
    };
    // The iPhone app's save pearl, inside the card's top-right corner (the owner, 10 Dec 2026), and its report
    // flag, in the top-left one (the owner, 23 Dec 2026).
    pinAt(cornerAnchor.el, CARD_W / 2 - CORNER_INSET, CARD_H / 2 - CORNER_INSET);
    pinAt(reportAnchor.el, -CARD_W / 2 + CORNER_INSET, CARD_H / 2 - CORNER_INSET);
    // Its speakers, beside the word and its sentence (the owner, 28 Dec 2026).
    if (band.word) pinAt(speakAnchors.word, (band.word.x - 0.5) * CARD_W, (0.5 - band.word.y) * CARD_H);
    if (band.sentence) pinAt(speakAnchors.sentence, (band.sentence.x - 0.5) * CARD_W, (0.5 - band.sentence.y) * CARD_H);
    // The headword's glow and hint (src/ui/WordTapHint.tsx): over the word, as wide as its text.
    const tap = wordTap.el;
    if (tap) {
      headTop.set(0, CARD_H / 2 - band.top * CARD_H, 0).applyMatrix4(focusedCard.matrix).project(camera);
      const hh = Math.max(8, Math.round(2 * (hy - ((1 - headTop.y) / 2) * size.height)));
      const moved = `translate3d(${hx}px, ${hy}px, 0)`;
      if (tap.style.transform !== moved) tap.style.transform = moved;
      tap.style.setProperty('--hw', `${Math.round((r - l) * 0.72)}px`);
      tap.style.setProperty('--hh', `${hh}px`);
      if ((tap.dataset.visible === 'true') !== settled) tap.dataset.visible = String(settled);
    }
  });
  return null;
}
