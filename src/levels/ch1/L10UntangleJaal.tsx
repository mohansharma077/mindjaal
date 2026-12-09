import { BlurMask, DashPathEffect, Group, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, countCrossings, dist } from '../../game/geometry';
import { colors } from '../../theme';
import { addChain, appendChain, emptyRope, pin, stepRope, type Rope } from '../../physics/rope';
import { Sky } from '../art';

/** Node 0 is a hub; 1–6 form a ring; two outer chords. Planar, 11 threads. */
export const EDGES = [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 1, 0, 1, 0, 3, 0, 5, 2, 4, 4, 6];
/** Tangled start (11 crossings). */
export const START: [number, number][] = [
  [180, 190], [282, 239], [307, 349], [53, 349], [78, 239], [236, 437], [124, 437],
];
/** One known untangled layout (used by tests to prove the puzzle is solvable). */
export const SOLUTION: [number, number][] = [
  [180, 330], [130, 320], [60, 470], [180, 430], [300, 470], [230, 320], [180, 140],
];

const N = 7;
const M = EDGES.length / 2;
const P = 10; // particles per thread
const REST = 150; // thread length: farther apart than this and it pulls taut
const SEG = REST / (P - 1);
const NODE_R = 15;

interface NetRope extends Rope {
  taut: number[];
  lastHum: number;
}

function UntangleJaal({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const nx = useSharedValue(START.map((p) => p[0]));
  const ny = useSharedValue(START.map((p) => p[1]));
  const drag = useSharedValue(-1);
  const off = useSharedValue({ x: 0, y: 0 });
  const rope = useSharedValue<NetRope>({ ...emptyRope(), taut: [], lastHum: 0 });
  const solved = useSharedValue(0);
  const done = useSharedValue(false);

  // Each knot/thread plays at its own pitch so the net sounds like a loose instrument.
  const hum = (count: number) => host.audio.play('hum', { volume: 0.18 + Math.min(0.3, count * 0.08), rate: 0.9 + (count % 3) * 0.12 });
  const pluck = () => {
    host.audio.play('pluck', { volume: 0.5, rate: 0.8 + (drag.get() % 4) * 0.15 });
    host.haptics.tick();
  };
  const lowTick = () => host.haptics.lowTick();
  const onSolve = () => {
    host.audio.play('chime', { volume: 0.5, rate: 0.9 });
    host.haptics.heavy();
    for (let i = 0; i < N; i++) burst.burst(nx.value[i], ny.value[i], { count: 12, speed: 90, life: 1, size: 2 });
    setTimeout(() => host.onSolved(), 1700);
  };
  const check = (xs: number[], ys: number[]) => {
    if (done.value) return;
    if (countCrossings(xs, ys, EDGES) === 0) {
      done.value = true;
      solved.value = withTiming(1, { duration: 900 });
      onSolve();
    }
  };

  // Verlet rope simulation (shared physics module) for every thread, pinned to its two knots.
  useFrameCallback((info) => {
    if (host.frozen.value && !done.value) return;
    const xs = nx.value;
    const ys = ny.value;
    let newlyTaut = 0;
    rope.modify((r) => {
      'worklet';
      if (r.x.length === 0) {
        for (let e = 0; e < M; e++) {
          const a = EDGES[e * 2];
          const b = EDGES[e * 2 + 1];
          addChain(r, P, xs[a], ys[a], xs[b], ys[b], { segment: SEG, bend: 0.08 });
          r.taut.push(0);
        }
      }
      for (let e = 0; e < M; e++) {
        const base = e * P;
        pin(r, base, xs[EDGES[e * 2]], ys[EDGES[e * 2]]);
        pin(r, base + P - 1, xs[EDGES[e * 2 + 1]], ys[EDGES[e * 2 + 1]]);
      }
      stepRope(r, { dt: (info.timeSincePreviousFrame ?? 16) / 1000, gravity: 900, damping: 0.97, iterations: 6 });
      for (let e = 0; e < M; e++) {
        const a = EDGES[e * 2];
        const b = EDGES[e * 2 + 1];
        const taut = Math.hypot(xs[b] - xs[a], ys[b] - ys[a]) > REST * 0.97 ? 1 : 0;
        if (taut && !r.taut[e]) newlyTaut++;
        r.taut[e] = taut;
      }
      const now = clock.value;
      if (newlyTaut > 0 && now - r.lastHum > 0.25) {
        r.lastHum = now;
        scheduleOnRN(hum, newlyTaut);
      }
      return r;
    });
  });

  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => {
      if (done.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      let best = -1;
      let bd = 40;
      for (let i = 0; i < N; i++) {
        const d = dist(p.x, p.y, nx.value[i], ny.value[i]);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best >= 0) {
        drag.value = best;
        off.value = { x: nx.value[best] - p.x, y: ny.value[best] - p.y };
        scheduleOnRN(pluck);
      }
    })
    .onUpdate((e) => {
      const i = drag.value;
      if (i < 0) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      const xs = nx.value.slice();
      const ys = ny.value.slice();
      xs[i] = clamp(p.x + off.value.x, 20, 340);
      ys[i] = clamp(p.y + off.value.y, 40, 530);
      nx.set(xs);
      ny.set(ys);
      if (Math.abs(e.velocityX) + Math.abs(e.velocityY) > 900) scheduleOnRN(lowTick);
    })
    .onFinalize(() => {
      if (drag.value < 0) return;
      drag.value = -1;
      scheduleOnRN(check, nx.value, ny.value);
    });

  // Split threads into crossing (rose) and clear (gold) paths.
  const paths = useDerivedValue(() => {
    const flags: number[] = [];
    countCrossings(nx.value, ny.value, EDGES, flags);
    const r = rope.value;
    const bad = Skia.PathBuilder.Make();
    const good = Skia.PathBuilder.Make();
    if (r.x.length === M * P) {
      for (let e = 0; e < M; e++) {
        appendChain(flags[e] ? bad : good, r, e * P, e * P + P - 1);
      }
    }
    return { bad: bad.detach(), good: good.detach() };
  });
  const badPath = useDerivedValue(() => paths.value.bad);
  const goodPath = useDerivedValue(() => paths.value.good);
  const knots = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    for (let i = 0; i < N; i++) p.addCircle(nx.value[i], ny.value[i], NODE_R);
    return p.detach();
  });
  const knotCores = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const pulse = 1 + Math.sin(clock.value * 2) * 0.08;
    for (let i = 0; i < N; i++) p.addCircle(nx.value[i], ny.value[i], 5 * pulse);
    return p.detach();
  });
  const goodColor = useDerivedValue(() => (solved.value > 0.5 ? colors.mint : colors.gold));
  const glowO = useDerivedValue(() => 0.35 + solved.value * 0.5);

  return (
    <SceneView scene={scene} gesture={pan} label="Seven glowing knots joined by tangled threads. Drag the knots until no threads cross.">
      <Sky top="#151A36" bottom="#2A1E2E" />
      <Group opacity={glowO}>
        <Path path={goodPath} color={goodColor} style="stroke" strokeWidth={6} strokeCap="round">
          <BlurMask blur={7} style="normal" />
        </Path>
      </Group>
      <Path path={goodPath} color={goodColor} style="stroke" strokeWidth={2} strokeCap="round" strokeJoin="round" />
      <Path path={badPath} color={colors.rose} style="stroke" strokeWidth={2.4} strokeCap="round" strokeJoin="round" opacity={0.95}>
        <DashPathEffect intervals={[7, 6]} />
      </Path>
      <Path path={knots} color={colors.gold} opacity={0.25}>
        <BlurMask blur={10} style="normal" />
      </Path>
      <Path path={knots} color="#1E2547" />
      <Path path={knots} color={colors.gold} style="stroke" strokeWidth={2} />
      <Path path={knotCores} color={colors.gold} />
      <Path path={burst.path} color={colors.mint} />
    </SceneView>
  );
}

export const level10: LevelDef = {
  id: 10,
  chapter: 1,
  title: { en: 'Untangle the Jaal', hi: 'जाल सुलझाओ' },
  prompt: { en: 'Untangle the net.', hi: 'जाल को सुलझाओ।' },
  hints: [
    'Rose, dashed threads cross another thread. Solid gold ones are free.',
    'Start with the knot that has the most threads and give it room. Work outward.',
    'Drag knots until every thread is gold and none cross. One answer: a big triangle of three outer knots, the busiest knot in the middle, the rest between them. (Touch only. Crossing threads are dashed as well as rose.)',
  ],
  answer: 'Drag the 7 knots into a layout where no threads cross.',
  capabilities: ['drag'],
  wrongLines: [
    'The net hums in disagreement.',
    'Still tangled. Makdi would be proud of this knot.',
    'Threads crossing threads crossing threads.',
  ],
  idle: 'Threads sag and sway under rope physics; knots pulse softly; taut threads hum.',
  flourish: 'Every thread flushes mint, the knots burst into light and the whole net glows.',
  Content: UntangleJaal,
};
