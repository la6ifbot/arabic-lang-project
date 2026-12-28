import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useAccount } from '../account/store';
import { openAnatomy } from '../state/dialogs';
import { noteWordTap } from '../lib/wordTap';
import { acquireCardTexture, releaseCardTexture } from './texturePool';
import { fullWord } from '../lib/wordDetails';
import { isNativeApp } from '../lib/nativeApp';
import { cardLinks, litKey, tapCard } from '../lib/sentenceLinks';
import { drawCard, type CardHead } from '../lib/cardTexture';
import { cancelIdle, whenIdle } from '../lib/idle';
import { APP_AXIS_LOCK_PX } from '../lib/swipeGesture';
import { withVoice } from '../lib/voiceLoader';
import { saveAnchor } from '../state/anchors';
import { depthOf } from '../progress/queue';
import { useProgress } from '../state/progress';
import { EXIT_MS, gesture, MAX_ZOOM, setMaxZoom, setPan, useDurar } from '../state/store';
import { emitBubbles } from './Bubbles';
import { createCardMaterial, createShaftMaterial } from './cardMaterial';
import { CARD_H, CARD_W, hashSeed, smoothDamp, type Layout, type Pose } from './layout';
import { STILL } from './uniforms';

const CARD_GEOMETRY = new THREE.PlaneGeometry(CARD_W, CARD_H, 20, 28);
const SHAFT_GEOMETRY = new THREE.PlaneGeometry(CARD_W * 1.7, 16);

/** Surfacing choreography (ms): the light finds the pearl, then it rises and breaks the surface. */
const SURFACE_HOLD = 550;
const SURFACE_END = 3600;
/** Next / previous: the turned-away card glides aside (the way it was swiped), then back into the water. */
const TURN_HOLD = 900;
/** How long a card Next sent to the back of the queue stays drawn: its glide aside, then its fade. */
export const LEAVE_MS = TURN_HOLD + 1500;
/** “I know it”: the card rises and catches the light for this long, then sinks into the deep. */
const RISE_MS = 700;

const KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's'] as const;
const APP = isNativeApp();

/** Mirrored for the tests on the card's anchor (src/ui/SaveAnchor.tsx): what's lit, and each sentence word's centre. */
function mirrorLinks(lit: string) {
  const el = saveAnchor.el;
  if (!el) return;
  el.dataset.lit = lit;
  el.dataset.words = cardLinks.words
    .map((w) => `${w.side}${w.ex}.${w.i}@${((w.x0 + w.x1) / 2).toFixed(3)},${((w.y0 + w.y1) / 2).toFixed(3)}`)
    .join(' ');
}
const GLINT_MS = 1150;

/** Live pose of the focused card, read by the scene to pin HTML controls (e.g. Save) to it. */
export const focusedCard = { slug: '', matrix: new THREE.Matrix4(), focus: 0, opacity: 0, head: { top: 0.08, bottom: 0.4 } as CardHead, ink: 1 };

/** True when a point on the card (uv) is on its headword or transliteration. */
const onHeadword = (uv: THREE.Vector2 | undefined, head: { top: number; bottom: number } | undefined) =>
  !!uv && !!head && 1 - uv.y >= head.top && 1 - uv.y <= head.bottom;

interface Sim {
  pose: Pose;
  vel: Record<(typeof KEYS)[number], { v: number }>;
  opacity: number;
  focus: number;
  hover: number;
}

interface Props {
  slug: string;
  /** Position in the rotation queue; 0 = focused, -1 = departing (sinking away, or turned away by Next), -2 = drifting. */
  index: number;
  departAt?: number;
  /** Drifting slot, for known words out of the rotation. */
  drift?: number;
  /**
   * Turned away by Next and gone to the back of the queue, out of the drawn cards (CardField.tsx, in
   * the app): it glides aside like Previous's card, then fades instead of settling into a slot.
   */
  leaving?: { at: number; dir: 1 | -1 };
  layout: Layout;
  reducedMotion: boolean;
}

export function PearlCard({ slug, index, departAt, drift, leaving, layout, reducedMotion }: Props) {
  const word = fullWord(slug)!;
  const gl = useThree((s) => s.gl);
  const seed = useMemo(() => hashSeed(slug), [slug]);
  const texture = useMemo(() => acquireCardTexture(word, Math.min(8, gl.capabilities.getMaxAnisotropy())), [word, gl]);
  useEffect(() => () => releaseCardTexture(slug), [slug]);
  useEffect(() => () => cancelIdle(boxing.current), []);
  const material = useMemo(() => createCardMaterial(texture, seed), [texture, seed]);
  const shaftMaterial = useMemo(() => createShaftMaterial(), []);
  useEffect(
    () => () => {
      material.dispose();
      shaftMaterial.dispose();
    },
    [material, shaftMaterial],
  );

  const group = useRef<THREE.Group>(null);
  const shaft = useRef<THREE.Mesh>(null);
  const sim = useRef<Sim | null>(null);
  // In the app: what this card's own text shows lit ('' = nothing), and a pending draw of its word boxes.
  const shownLit = useRef('');
  const boxing = useRef(0);
  const hovered = useRef(false);
  const indexRef = useRef(index);
  indexRef.current = index;
  const driftRef = useRef(drift);
  driftRef.current = drift;
  const leavingRef = useRef(leaving);
  leavingRef.current = leaving;

  useFrame((state, rawDt) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.25); // keeps near real-time pacing even on very slow devices
    const now = performance.now();
    const t = STILL ? 0 : state.clock.elapsedTime;
    const { surfacing, turn } = useDurar.getState();
    const idx = indexRef.current;
    const slot = driftRef.current;
    // Mastery: each word sits at the depth of its box (unseen words mid-water).
    const depth = depthOf(useProgress.getState().map[slug]?.box);
    const surf = surfacing && surfacing.slug === slug ? now - surfacing.at : -1;
    const rising = idx === 0 && surf >= 0 && surf < SURFACE_END;

    if (!sim.current) {
      const start = rising
        ? layout.abyss(seed)
        : slot !== undefined
          ? layout.drift(slot, depth)
          : idx > 0
            ? layout.slot(idx, depth)
            : layout.focus();
      const pose = { ...start };
      if (!rising && idx !== 0) pose.z -= 5; // emerge from the murk
      sim.current = {
        pose,
        vel: Object.fromEntries(KEYS.map((k) => [k, { v: 0 }])) as Sim['vel'],
        opacity: 0,
        focus: idx === 0 && !rising ? 1 : 0,
        hover: 0,
      };
    }
    const s = sim.current;

    // ---- Target pose -------------------------------------------------------------------------
    let target: Pose;
    let smooth = 1.1;
    let opacityTarget = 1;
    let focusTarget = 0;

    if (departAt !== undefined) {
      const since = now - departAt;
      const k = since / EXIT_MS;
      if (reducedMotion) {
        // No rise and no sinking: the card fades where it is.
        target = { ...s.pose };
        smooth = 1.2;
      } else if (since < RISE_MS) {
        // “I know it”: up toward the light first…
        const f = layout.focus();
        target = { ...f, y: f.y + layout.halfH(f.z) * 0.22, rx: -0.12, s: f.s * 1.04 };
        smooth = 0.28;
      } else {
        // …then down into the deep.
        target = layout.sunk(s.pose.x, depth);
        smooth = 1.2;
      }
      opacityTarget = k < (reducedMotion ? 0.05 : 0.4) ? 1 : 0;
    } else if (leavingRef.current) {
      // Turned away by Next: off the side it was swiped to, as Previous's card does, then gone.
      const since = now - leavingRef.current.at;
      if (reducedMotion) {
        target = { ...s.pose };
        opacityTarget = 0;
        smooth = 0.2;
      } else {
        target = layout.aside(leavingRef.current.dir);
        opacityTarget = since < TURN_HOLD ? 1 : 0;
        smooth = 0.45;
      }
    } else if (idx === 0) {
      target = layout.focus();
      // Zoom only as far as this card's widest line still fits across the screen.
      setMaxZoom(layout.fitZoom(texture.userData.textWidth ?? 0.8, MAX_ZOOM));
      target.s *= gesture.zoom;
      // An enlarged card can be dragged up/down, but only until its top or bottom edge is in view.
      const worldPerPx = (layout.halfH(0) * 2) / state.size.height;
      const maxPan = Math.max(0, (CARD_H * target.s) / 2 - layout.halfH(0) * 0.8) / worldPerPx;
      setPan(Math.max(-maxPan, Math.min(maxPan, gesture.panPx)));
      target.y -= gesture.panPx * worldPerPx;
      focusTarget = 1;
      smooth = gesture.pinching ? 0.08 : 0.95;
      if (rising) {
        smooth = surf < SURFACE_HOLD ? 40 : 1.15;
        focusTarget = surf < SURFACE_HOLD + 900 ? 0 : 1;
      }
      // In the app a finger resting on the card (a tap on a word) doesn't move it; only a drag does.
      if ((gesture.dragging && !APP) || gesture.dragPx !== 0 || gesture.dragPy !== 0) {
        const worldPerPx = (layout.halfW(0) * 2) / state.size.width;
        const dx = gesture.dragPx * worldPerPx;
        const n = gesture.dragPx / state.size.width;
        // Up toward “I know it”: the card follows the finger and tips back a little to the light.
        const up = -gesture.dragPy / state.size.height;
        target = {
          ...target,
          x: target.x + dx,
          y: target.y - Math.abs(n) * 0.6 * (n > 0 ? 1 : -0.4) - gesture.dragPy * ((layout.halfH(0) * 2) / state.size.height),
          rz: -n * 0.5,
          ry: n * 0.9,
          rx: Math.abs(n) * 0.3 - up * 0.5,
        };
        smooth = 0.07;
      }
    } else if (slot !== undefined) {
      // Out of the rotation: sink (after a “known” swipe) or drift in, and stay low at its depth.
      target = layout.drift(slot, depth);
      smooth = 1.5;
    } else {
      target = layout.slot(idx, depth);
      const turning = turn && turn.slug === slug ? now - turn.at : -1;
      if (turning >= 0 && turning < TURN_HOLD) {
        // A page turned: the card glides off the way it was swiped. Never blocks: the new card is
        // already in focus and takes gestures while this one goes.
        if (reducedMotion) {
          target = { ...s.pose };
          opacityTarget = 0;
          smooth = 0.2;
        } else {
          target = layout.aside(turn!.dir);
          smooth = 0.45;
        }
      } else if (reducedMotion && turning >= 0 && s.opacity < 0.05) {
        // Faded out in place: reappear quietly in its slot instead of drifting there.
        Object.assign(s.pose, target);
      }
    }

    // Idle underwater sway.
    const amp = reducedMotion ? 0.3 : 1;
    const calm = idx === 0 && departAt === undefined ? 0.35 : 1;
    target = {
      ...target,
      y: target.y + Math.sin(t * 0.37 + seed * 20) * 0.06 * amp * calm,
      rx: target.rx + Math.sin(t * 0.29 + seed * 11) * 0.035 * amp * calm,
      ry: target.ry + Math.sin(t * 0.23 + seed * 7) * 0.06 * amp * calm,
      rz: target.rz + Math.sin(t * 0.19 + seed * 5) * 0.02 * amp * calm,
    };

    // ---- Integrate ----------------------------------------------------------------------------
    for (const k of KEYS) s.pose[k] = smoothDamp(s.pose[k], target[k], s.vel[k], k === 's' ? smooth * 0.9 : smooth, dt);
    s.opacity += (opacityTarget - s.opacity) * (1 - Math.exp(-dt * (opacityTarget > s.opacity ? 1.6 : 2.2)));
    // In the app a card comes into focus (and sharp) in about a third of the time (the owner, 9 Dec 2026).
    s.focus += (focusTarget - s.focus) * (1 - Math.exp(-dt * (APP ? 6 : 2.2)));
    s.hover += ((hovered.current && (idx > 0 || idx === -2) ? 1 : 0) - s.hover) * (1 - Math.exp(-dt * 6));

    g.position.set(s.pose.x, s.pose.y, s.pose.z);
    g.rotation.set(s.pose.rx, s.pose.ry, s.pose.rz);
    g.scale.setScalar(s.pose.s);

    const u = material.uniforms;
    u.uFocus.value = s.focus;
    u.uOpacity.value = s.opacity;
    u.uHover.value = s.hover;
    u.uPulse.value = 0;
    // The light catches the card: rising after a search, lifted toward “I know it”, and on its way up.
    const lifted = idx === 0 && departAt === undefined ? Math.min(1, -gesture.dragPy / (state.size.height * 0.16)) * 0.6 : 0;
    const known = departAt !== undefined && !reducedMotion ? Math.sin(Math.PI * THREE.MathUtils.clamp((now - departAt) / (RISE_MS + 500), 0, 1)) : 0;
    u.uGlow.value = Math.max(rising ? Math.max(0, Math.sin(Math.PI * THREE.MathUtils.clamp((surf - 1700) / 1700, 0, 1))) : 0, lifted, known);
    const glint = useAccount.getState().glint;
    const gk = glint && glint.slug === slug ? (now - glint.at) / GLINT_MS : -1;
    u.uGlint.value = gk >= 0 && gk <= 1 ? gk : -1;
    u.uStill.value = reducedMotion ? 1 : 0;
    // The focused card's own text fades while its sharp copy covers it (CrispText.tsx).
    u.uInk.value = idx === 0 && departAt === undefined && focusedCard.slug === slug ? focusedCard.ink : 1;

    if (idx === 0 && departAt === undefined) {
      g.updateMatrixWorld();
      focusedCard.slug = slug;
      focusedCard.matrix.copy(g.matrixWorld);
      focusedCard.focus = s.focus;
      focusedCard.opacity = s.opacity;
      if (texture.userData.head) focusedCard.head = texture.userData.head;
    }

    // In the iPhone app the card's own text is the only one (CrispText.tsx; the owner, 10 Dec 2026: no
    // change of sharpness), so its tapped or read sentence words are lit on the card itself: its
    // picture is drawn again whenever what's lit changes. Once it is in front its words' boxes are
    // worked out for the taps (the same picture, so nothing to send to the GPU).
    if (APP) {
      const front = idx === 0 && departAt === undefined && focusedCard.slug === slug && s.focus > 0.5;
      const lit = front && cardLinks.slug === slug ? cardLinks.lit : null;
      const key = litKey(lit);
      const canvas = texture.image as HTMLCanvasElement;
      if (front && cardLinks.drawn !== slug && !boxing.current) {
        boxing.current = whenIdle(() => {
          boxing.current = 0;
          if (focusedCard.slug !== slug) return;
          drawCard(canvas, word, undefined, { words: cardLinks.words, lit: null });
          cardLinks.drawn = slug;
          mirrorLinks('');
        });
      }
      if (key !== shownLit.current && (!front || cardLinks.drawn === slug)) {
        drawCard(canvas, word, undefined, front ? { words: cardLinks.words, lit } : undefined);
        texture.needsUpdate = true;
        shownLit.current = key;
        if (front) mirrorLinks(key);
      }
    }

    // Light shaft + bubble wake while surfacing.
    const sh = shaft.current;
    if (sh) {
      const a = rising ? Math.min(1, surf / 350) * (1 - THREE.MathUtils.smoothstep(surf, 1900, 3300)) : 0;
      (sh.material as THREE.ShaderMaterial).uniforms.uOpacity.value = a;
      sh.visible = a > 0.002;
    }
    if (rising && !reducedMotion && surf > SURFACE_HOLD * 0.6 && surf < 2900) {
      const bottom = s.pose.y - (CARD_H / 2) * s.pose.s * 0.8;
      emitBubbles(s.pose.x, bottom, s.pose.z - 0.2, CARD_W * s.pose.s * 0.9, 2);
    }
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > (APP ? APP_AXIS_LOCK_PX : 8) || indexRef.current === -1) return;
    // The focused card: a tap on its headword unthreads it into its letters. In the iPhone app a tap
    // on a word of its sentences lights that word and its counterpart in the other language.
    if (indexRef.current === 0) {
      if (onHeadword(e.uv, texture.userData.head) && (sim.current?.focus ?? 0) > 0.6) {
        noteWordTap();
        openAnatomy(slug);
      } else if (APP && e.uv) {
        // And the voice says it (the owner, 23 Dec 2026: "the voice says that word that is highlighted").
        const lit = tapCard(slug, word.examples, e.uv.x, 1 - e.uv.y);
        withVoice((v) => v.sayWords(slug, lit));
      }
      return;
    }
    useDurar.getState().surface(slug);
  };
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    hovered.current = true;
    if (indexRef.current > 0 || indexRef.current === -2) document.body.dataset.cursor = 'pointer';
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (indexRef.current !== 0 || gesture.dragging) return;
    const over = onHeadword(e.uv, texture.userData.head);
    if (over !== (document.body.dataset.cursor === 'pointer')) {
      if (over) document.body.dataset.cursor = 'pointer';
      else delete document.body.dataset.cursor;
    }
  };
  const onOut = () => {
    hovered.current = false;
    delete document.body.dataset.cursor;
  };

  return (
    <group ref={group}>
      <mesh geometry={CARD_GEOMETRY} material={material} onClick={onClick} onPointerOver={onOver} onPointerMove={onMove} onPointerOut={onOut} />
      <mesh
        ref={shaft}
        geometry={SHAFT_GEOMETRY}
        material={shaftMaterial}
        position={[0, 8 - CARD_H * 0.25, -0.15]}
        visible={false}
        renderOrder={10}
        raycast={() => null}
      />
    </group>
  );
}
