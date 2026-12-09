import { BlurMask, Circle, DashPathEffect, Group, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, dist } from '../../game/geometry';
import { addLink, appendChain, emptyRope, pin, stepRope, type Rope } from '../../physics/rope';
import { colors } from '../../theme';
import { ellipse, roundRect } from '../art';
import { violet, VioletSky } from './common';

/**
 * The rope lies on a table (top view, no gravity, lots of friction). It is one
 * verlet chain: left tail → loop → right tail, with the loop's two ends tied
 * together at the knot. The loop's length is the knot's looseness: pulling the
 * ends apart feeds rope out of the loop (tighter); pushing both ends into the
 * knot feeds rope back in (looser). A loose loop can be slipped over an end.
 */
export const TAIL_P = 14;
export const LOOP_P = 21;
const SEG = 9;
export const TAIL_LEN = (TAIL_P - 1) * SEG;
export const A = TAIL_P - 1; // loop entry particle
export const B = A + LOOP_P - 1; // loop exit particle
export const N = B + TAIL_P;
const MID = A + Math.floor((LOOP_P - 1) / 2); // the loop's far point
export const LOOP_MIN = 44;
export const LOOP_START = 72;
export const LOOP_FREE = 190;
const LOOP_MAX = 280;
const HOME: [number, number][] = [
  [78, 236],
  [282, 236],
];
const KNOT_HOME = { x: 180, y: 240 };

/** Pure looseness update (also used by tests). */
export function nextLoopLength(loop: number, endDist: number, nearKnot: [number, number], dt: number): number {
  'worklet';
  const maxD = 2 * TAIL_LEN;
  let L = loop;
  if (endDist > maxD * 0.9) L -= 170 * dt * Math.min(1.5, (endDist - maxD * 0.9) / (maxD * 0.1));
  if (nearKnot[0] < 72 && nearKnot[1] < 72) L += 120 * dt;
  return Math.min(LOOP_MAX, Math.max(LOOP_MIN, L));
}

interface KnotRope extends Rope {
  loop: number;
  /** first link index of loop segments, loop bends */
  segL: number;
  bendL: number;
  cross: number;
  freed: number;
  hum: number;
}

function buildRope(): KnotRope {
  'worklet';
  const r: KnotRope = { ...emptyRope(), loop: LOOP_START, segL: 0, bendL: 0, cross: 0, freed: 0, hum: 0 };
  const push = (x: number, y: number) => {
    r.x.push(x);
    r.y.push(y);
    r.ox.push(x);
    r.oy.push(y);
    r.w.push(1);
  };
  // left tail
  for (let k = 0; k < TAIL_P; k++) {
    const u = k / (TAIL_P - 1);
    push(HOME[0][0] + (KNOT_HOME.x - 4 - HOME[0][0]) * u, HOME[0][1] + (KNOT_HOME.y - HOME[0][1]) * u);
  }
  // loop (excluding A, already pushed), hanging below the knot as a circle
  const R = LOOP_START / (2 * Math.PI);
  for (let k = 1; k < LOOP_P; k++) {
    const t = -Math.PI / 2 - (k / (LOOP_P - 1)) * Math.PI * 2;
    push(KNOT_HOME.x + Math.cos(t) * R, KNOT_HOME.y + R + Math.sin(t) * R);
  }
  // right tail (B already pushed)
  for (let k = 1; k < TAIL_P; k++) {
    const u = k / (TAIL_P - 1);
    push(KNOT_HOME.x + 4 + (HOME[1][0] - KNOT_HOME.x - 4) * u, KNOT_HOME.y + (HOME[1][1] - KNOT_HOME.y) * u);
  }
  // segments
  for (let i = 0; i < A; i++) addLink(r, i, i + 1, SEG);
  r.segL = r.rest.length;
  for (let i = A; i < B; i++) addLink(r, i, i + 1, LOOP_START / (LOOP_P - 1));
  for (let i = B; i < N - 1; i++) addLink(r, i, i + 1, SEG);
  // gentle bending on the tails, circular bending on the loop
  for (let i = 0; i < A - 1; i++) addLink(r, i, i + 2, SEG * 2, 0.06);
  for (let i = B; i < N - 2; i++) addLink(r, i, i + 2, SEG * 2, 0.06);
  r.bendL = r.rest.length;
  for (let i = A; i < B - 1; i++) addLink(r, i, i + 2, 1, 0.2);
  // the knot: loop entry and exit held together
  r.cross = addLink(r, A, B, 5, 1);
  return r;
}

function TightKnot({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const hx = useSharedValue([HOME[0][0], HOME[1][0]]);
  const hy = useSharedValue([HOME[0][1], HOME[1][1]]);
  const rope = useSharedValue<KnotRope | null>(null);
  const drag = useSharedValue(-1); // 0/1 = an end, 2 = the loop
  const loopPt = useSharedValue({ x: 0, y: 0 });
  const off = useSharedValue({ x: 0, y: 0 });
  const warned = useSharedValue(0); // 1 = "tighter" said this pull, 2 = "loosen first" said
  const loose = useSharedValue(0);
  const done = useSharedValue(false);
  const glow = useSharedValue(0);

  const tick = () => host.haptics.tick();
  const creak = (looser: number) => {
    host.audio.play('hum', { volume: 0.25, rate: looser ? 1.25 : 0.7 });
    host.haptics.lowTick();
  };
  const tighter = () => host.onWrong(undefined, 'Pulling only makes it tighter.');
  const tooTight = () => host.whisper('Too tight to slip off. Loosen it first.');
  const solve = () => {
    host.audio.play('whoosh', { volume: 0.5 });
    host.haptics.crescendo();
    setTimeout(() => host.audio.play('chime', { volume: 0.55 }), 350);
    setTimeout(() => host.onSolved(), 2000);
  };
  const sparkAt = (x: number, y: number) => burst.burst(x, y, { count: 40, speed: 150, life: 1.2 });

  useFrameCallback((info) => {
    if (host.frozen.value && !done.value) return;
    const dt = Math.min(1 / 30, (info.timeSincePreviousFrame ?? 16) / 1000);
    if (done.value) {
      // freed: the ends ease apart and the rope lies out straight
      const e = 1 - Math.pow(0.04, dt);
      hx.value = [hx.value[0] + (24 - hx.value[0]) * e, hx.value[1] + (336 - hx.value[1]) * e];
      hy.value = [hy.value[0] + (250 - hy.value[0]) * e, hy.value[1] + (250 - hy.value[1]) * e];
    }
    const H0x = hx.value[0];
    const H0y = hy.value[0];
    const H1x = hx.value[1];
    const H1y = hy.value[1];
    let msg = 0;
    rope.modify((r0) => {
      'worklet';
      const r = r0 ?? buildRope();
      pin(r, 0, H0x, H0y);
      pin(r, N - 1, H1x, H1y);
      const kx = (r.x[A] + r.x[B]) / 2;
      const ky = (r.y[A] + r.y[B]) / 2;
      if (!done.value) {
        const before = r.loop;
        r.loop = nextLoopLength(r.loop, Math.hypot(H1x - H0x, H1y - H0y), [Math.hypot(H0x - kx, H0y - ky), Math.hypot(H1x - kx, H1y - ky)], dt);
        const delta = r.loop - before;
        if (Math.abs(delta) > 0.01) {
          r.hum += Math.abs(delta);
          if (r.hum > 22) {
            r.hum = 0;
            msg = delta > 0 ? 2 : 3;
          }
        }
        if (r.loop <= LOOP_MIN + 0.5 && delta === 0 && drag.value >= 0 && drag.value < 2 && Math.hypot(H1x - H0x, H1y - H0y) > 2 * TAIL_LEN * 0.92) msg = 1;
      }
      if (done.value) {
        // freed: take up the slack so the rope lies out straight between its ends
        const target = Math.max(30, Math.hypot(H1x - H0x, H1y - H0y) - 2 * TAIL_LEN - 4);
        r.loop += (target - r.loop) * (1 - Math.pow(0.05, dt));
      }
      // loop segment and circular-bend rest lengths follow the looseness
      const segs = LOOP_P - 1;
      const seg = r.loop / segs;
      const chord = (r.loop / Math.PI) * Math.sin((2 * Math.PI) / segs);
      for (let l = 0; l < segs; l++) r.rest[r.segL + l] = seg;
      for (let l = 0; l < segs - 1; l++) r.rest[r.bendL + l] = done.value ? seg * 2 : chord;
      if (done.value) r.stiff[r.cross] = 0;
      // the far point of the loop follows the finger while dragged
      if (drag.value === 2) pin(r, MID, loopPt.value.x, loopPt.value.y, false);
      stepRope(r, { dt, gravity: 0, damping: 0.8, iterations: 14 });
      if (drag.value === 2) {
        r.x[MID] += (loopPt.value.x - r.x[MID]) * 0.6;
        r.y[MID] += (loopPt.value.y - r.y[MID]) * 0.6;
      }
      return r;
    });
    const r = rope.value!;
    loose.value = r.loop >= LOOP_FREE ? 1 : 0;
    // slipping the loop over a rope end frees the knot (only when loose)
    if (!done.value && drag.value === 2 && r.loop >= LOOP_FREE) {
      for (let i = 0; i < 2; i++) {
        if (dist(r.x[MID], r.y[MID], H0x * (1 - i) + H1x * i, H0y * (1 - i) + H1y * i) < 34) {
          done.value = true;
          drag.value = -1;
          glow.value = withTiming(1, { duration: 700 });
          scheduleOnRN(sparkAt, (r.x[A] + r.x[B]) / 2, (r.y[A] + r.y[B]) / 2);
          scheduleOnRN(solve);
          break;
        }
      }
    }
    if (msg === 1 && warned.value !== 1) {
      warned.value = 1;
      scheduleOnRN(tighter);
    } else if (msg === 2 || msg === 3) scheduleOnRN(creak, msg === 2 ? 1 : 0);
  });

  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => {
      if (done.value || !rope.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      const r = rope.value;
      for (let i = 0; i < 2; i++) {
        if (dist(p.x, p.y, hx.value[i], hy.value[i]) < 36) {
          drag.set(i);
          off.set({ x: hx.value[i] - p.x, y: hy.value[i] - p.y });
          if (warned.value === 1) warned.set(0);
          scheduleOnRN(tick);
          return;
        }
      }
      // grab the loop anywhere along it
      for (let i = A + 2; i < B - 1; i++) {
        if (dist(p.x, p.y, r.x[i], r.y[i]) < 26) {
          drag.set(2);
          loopPt.set({ x: r.x[MID], y: r.y[MID] });
          off.set({ x: r.x[MID] - p.x, y: r.y[MID] - p.y });
          scheduleOnRN(tick);
          return;
        }
      }
    })
    .onUpdate((e) => {
      const d = drag.value;
      if (d < 0 || done.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      if (d < 2) {
        const xs = hx.value.slice();
        const ys = hy.value.slice();
        let nx = clamp(p.x + off.value.x, 16, 344);
        let ny = clamp(p.y + off.value.y, 60, 520);
        // the rope can't stretch: keep the ends within reach of each other
        const ox = xs[1 - d];
        const oy = ys[1 - d];
        const reach = 2 * TAIL_LEN;
        const dd = Math.hypot(nx - ox, ny - oy);
        if (dd > reach) {
          nx = ox + ((nx - ox) / dd) * reach;
          ny = oy + ((ny - oy) / dd) * reach;
        }
        xs[d] = nx;
        ys[d] = ny;
        hx.set(xs);
        hy.set(ys);
      } else {
        loopPt.set({ x: p.x + off.value.x, y: p.y + off.value.y });
        const r = rope.value;
        if (!r) return;
        if (r.loop < LOOP_FREE && warned.value !== 2 && Math.hypot(loopPt.value.x - r.x[A], loopPt.value.y - r.y[A]) > r.loop * 0.5 + 10) {
          warned.set(2);
          scheduleOnRN(tooTight);
        }
      }
    })
    .onFinalize(() => {
      drag.set(-1);
    });

  // ----- drawing -----
  const ropePath = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const r = rope.value;
    if (r) appendChain(b, r, 0, N - 1);
    return b.detach();
  });
  const knotXY = useDerivedValue(() => {
    const r = rope.value;
    return r ? { x: (r.x[A] + r.x[B]) / 2, y: (r.y[A] + r.y[B]) / 2 } : KNOT_HOME;
  });
  const kx = useDerivedValue(() => knotXY.value.x);
  const ky = useDerivedValue(() => knotXY.value.y);
  const tightness = useDerivedValue(() => {
    const r = rope.value;
    return r ? 1 - (r.loop - LOOP_MIN) / (LOOP_FREE - LOOP_MIN) : 1;
  });
  const knotColor = useDerivedValue(() => (done.value ? colors.mint : loose.value ? colors.mint : colors.rose));
  const knotGlowO = useDerivedValue(() => (done.value ? 0 : 0.15 + Math.max(0, tightness.value) * 0.45));
  const knotR = useDerivedValue(() => 10 + Math.max(0, tightness.value) * 8);
  const ropeColor = useDerivedValue(() => (glow.value > 0.5 ? colors.gold : '#C9A27E'));
  const glowO = useDerivedValue(() => glow.value * 0.6);
  const h0x = useDerivedValue(() => hx.value[0]);
  const h0y = useDerivedValue(() => hy.value[0]);
  const h1x = useDerivedValue(() => hx.value[1]);
  const h1y = useDerivedValue(() => hy.value[1]);
  const pulse = useDerivedValue(() => 15 + Math.sin(clock.value * 3) * 2);

  return (
    <SceneView
      scene={scene}
      gesture={pan}
      label="A rope lies on a table with a tight knot in the middle. Each end of the rope has a handle you can drag. The knot's loop can be dragged too."
    >
      <VioletSky />
      {/* table */}
      <Path path={roundRect(-60, 60, 480, 470, 30)} color="#2A2148" />
      <Path path="M -60 140 L 420 140 M -60 260 L 420 260 M -60 380 L 420 380 M -60 500 L 420 500" color="rgba(0,0,0,0.18)" style="stroke" strokeWidth={1.5} />
      {/* knot strain glow */}
      <Group opacity={knotGlowO}>
        <Circle cx={kx} cy={ky} r={40} color={knotColor}>
          <BlurMask blur={16} style="normal" />
        </Circle>
      </Group>
      {/* rope: shadow, body, twist */}
      <Group transform={[{ translateX: 2 }, { translateY: 4 }]}>
        <Path path={ropePath} color="rgba(0,0,0,0.35)" style="stroke" strokeWidth={10} strokeCap="round" strokeJoin="round" />
      </Group>
      <Group opacity={glowO}>
        <Path path={ropePath} color={colors.gold} style="stroke" strokeWidth={16} strokeCap="round">
          <BlurMask blur={10} style="normal" />
        </Path>
      </Group>
      <Path path={ropePath} color="#7A5A3E" style="stroke" strokeWidth={10} strokeCap="round" strokeJoin="round" />
      <Path path={ropePath} color={ropeColor} style="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" />
      <Path path={ropePath} color="rgba(90,60,36,0.55)" style="stroke" strokeWidth={7} strokeCap="butt" strokeJoin="round">
        <DashPathEffect intervals={[3, 6]} />
      </Path>
      <Circle cx={kx} cy={ky} r={knotR} color={knotColor} opacity={0.18} />
      {/* handles at the rope ends */}
      <Circle cx={h0x} cy={h0y} r={pulse} color={colors.gold} opacity={0.18} />
      <Circle cx={h1x} cy={h1y} r={pulse} color={colors.gold} opacity={0.18} />
      <Circle cx={h0x} cy={h0y} r={10} color={violet.ink} />
      <Circle cx={h0x} cy={h0y} r={10} color={colors.gold} style="stroke" strokeWidth={2.5} />
      <Circle cx={h1x} cy={h1y} r={10} color={violet.ink} />
      <Circle cx={h1x} cy={h1y} r={10} color={colors.gold} style="stroke" strokeWidth={2.5} />
      <Path path={ellipse(180, 540, 120, 10)} color="rgba(0,0,0,0.2)" />
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level20: LevelDef = {
  id: 20,
  chapter: 2,
  title: { en: 'The Tight Knot', hi: 'कसी हुई गाँठ' },
  prompt: { en: 'Untie the knot.', hi: 'गाँठ खोलो।' },
  hints: [
    'Pulling a knot only ever makes it tighter.',
    'Push, don’t pull: bring both rope ends right up to the knot and the loop grows.',
    'Drag each rope end into the knot until the loop is big and glows mint, then drag the loop over one of the rope ends. (Touch only.)',
  ],
  answer: 'Push both ends into the knot to loosen it, then slip the loop over an end.',
  capabilities: ['drag'],
  wrongLines: ['Pulling only makes it tighter.', 'The knot squeaks and digs in.', 'Tighter and tighter. Try the opposite.'],
  idle: 'The rope rests on the table under real rope physics; the knot glows rose with strain and the rope-end handles pulse.',
  flourish: 'The loop slips free, the rope straightens out gold, and the knot bursts into a shower of light.',
  Content: TightKnot,
};
