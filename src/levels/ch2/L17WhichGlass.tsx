import { BlurMask, Group, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneBox, SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { colors } from '../../theme';
import { roundRect, Shape } from '../art';
import { inRect, SceneText, violet, VioletSky } from './common';

/** Pipe junctions. 0 is the tank outlet; 10, 11, 12 are glasses A, B, C. */
export const NODES: [number, number][] = [
  [180, 74], // 0 S
  [180, 134], // 1
  [80, 134], // 2
  [280, 134], // 3
  [80, 240], // 4
  [180, 240], // 5
  [280, 240], // 6
  [80, 336], // 7
  [180, 336], // 8
  [280, 336], // 9
  [80, 420], // 10 A
  [180, 420], // 11 B
  [280, 420], // 12 C
];
export const GLASS_NODES = [10, 11, 12];
export const GLASS_NAMES = ['A', 'B', 'C'];
/** [a, b, blocked] */
export const PIPES: [number, number, 0 | 1][] = [
  [0, 1, 0],
  [1, 2, 0],
  [1, 3, 0],
  [1, 5, 1], // the obvious straight drop to B is plugged
  [2, 4, 0],
  [3, 6, 0],
  [4, 5, 0],
  [5, 6, 1],
  [4, 7, 1],
  [5, 8, 0],
  [6, 9, 0],
  [9, 8, 1],
  [8, 7, 0],
  [8, 11, 0],
  [7, 10, 0],
  [9, 12, 0],
];

/** Water arrival distance at every node (Dijkstra over open pipes). Infinity = never. */
export function arrival(nodesIn?: typeof NODES, pipesIn?: typeof PIPES, source = 0): number[] {
  'worklet';
  // Defaults inside the body: worklets don't capture names used only in parameter defaults.
  const nodes = nodesIn ?? NODES;
  const pipes = pipesIn ?? PIPES;
  const n = nodes.length;
  const d: number[] = [];
  const seen: boolean[] = [];
  for (let i = 0; i < n; i++) {
    d.push(Infinity);
    seen.push(false);
  }
  d[source] = 0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!seen[i] && (u < 0 || d[i] < d[u])) u = i;
    if (u < 0 || d[u] === Infinity) break;
    seen[u] = true;
    for (let e = 0; e < pipes.length; e++) {
      const [a, b, blocked] = pipes[e];
      if (blocked || (a !== u && b !== u)) continue;
      const v = a === u ? b : a;
      const len = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
      if (d[u] + len < d[v]) d[v] = d[u] + len;
    }
  }
  return d;
}

/** Index (0..2) of the glass that fills first. */
export function firstGlass(): number {
  const d = arrival();
  let best = 0;
  for (let g = 1; g < GLASS_NODES.length; g++) if (d[GLASS_NODES[g]] < d[GLASS_NODES[best]]) best = g;
  return best;
}

const ARR = arrival();
const ANSWER = firstGlass();
const MAX_D = Math.max(...GLASS_NODES.map((g) => (ARR[g] === Infinity ? 0 : ARR[g]))) + 200;
const GLASS = { w: 54, h: 70 };
const glassRect = (g: number) => {
  'worklet';
  return { x: NODES[GLASS_NODES[g]][0] - GLASS.w / 2, y: NODES[GLASS_NODES[g]][1], w: GLASS.w, h: GLASS.h };
};
const SPEED = 260; // scene units per second

const PIPE_PATH = PIPES.map(([a, b]) => `M ${NODES[a][0]} ${NODES[a][1]} L ${NODES[b][0]} ${NODES[b][1]}`).join(' ');
const PLUGS = PIPES.filter((p) => p[2])
  .map(([a, b]) => {
    const mx = (NODES[a][0] + NODES[b][0]) / 2;
    const my = (NODES[a][1] + NODES[b][1]) / 2;
    const horiz = NODES[a][1] === NODES[b][1];
    return horiz ? roundRect(mx - 5, my - 11, 10, 22, 3) : roundRect(mx - 11, my - 5, 22, 10, 3);
  })
  .join(' ');

const WRONG: Record<number, string> = {
  0: 'Water does get there… the long way round.',
  1: 'It looks closest, but check that straight pipe.',
  2: 'Trace it again, from the tank down.',
};

function WhichGlass({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const front = useSharedValue(0); // water front distance
  const shake = useSharedValue(0);
  const shakeG = useSharedValue(-1);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const wrong = (g: number, x: number, y: number) => host.onWrong({ x, y }, WRONG[g]);
  const splash = () => {
    host.audio.play('splash', { volume: 0.5 });
    host.haptics.click();
  };
  const solve = () => {
    host.audio.play('whoosh', { volume: 0.4, rate: 0.7 });
    setTimeout(() => {
      splash();
      const r = glassRect(ANSWER);
      burst.burst(r.x + GLASS.w / 2, r.y + 10, { count: 26, speed: 110, life: 1, angle: -Math.PI / 2, spread: 2.2, gravity: 240 });
    }, (ARR[GLASS_NODES[ANSWER]] / SPEED) * 1000);
    setTimeout(() => host.onSolved(), (ARR[GLASS_NODES[ANSWER]] / SPEED) * 1000 + 1500);
  };

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    for (let g = 0; g < 3; g++) {
      if (inRect(p.x, p.y, glassRect(g), 8)) {
        if (g === ANSWER) {
          done.value = true;
          front.value = withTiming(MAX_D, { duration: (MAX_D / SPEED) * 1000, easing: Easing.linear });
          scheduleOnRN(solve);
        } else {
          shakeG.value = g;
          shake.value = withSequence(withTiming(1, { duration: 60 }), withTiming(-1, { duration: 80 }), withTiming(0, { duration: 60 }));
          scheduleOnRN(wrong, g, e.x, e.y);
        }
        return;
      }
    }
  });

  // Water: each open pipe fills from its earlier end as the front passes.
  const water = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const f = front.value;
    if (f <= 0) return b.detach();
    b.moveTo(NODES[0][0], NODES[0][1] - 16);
    b.lineTo(NODES[0][0], NODES[0][1]);
    for (let e = 0; e < PIPES.length; e++) {
      const [a0, b0, blocked] = PIPES[e];
      if (blocked) continue;
      const a = ARR[a0] <= ARR[b0] ? a0 : b0;
      const c = a === a0 ? b0 : a0;
      if (ARR[a] === Infinity || f <= ARR[a]) continue;
      const len = Math.hypot(NODES[c][0] - NODES[a][0], NODES[c][1] - NODES[a][1]);
      const k = Math.min(1, (f - ARR[a]) / len);
      b.moveTo(NODES[a][0], NODES[a][1]);
      b.lineTo(NODES[a][0] + (NODES[c][0] - NODES[a][0]) * k, NODES[a][1] + (NODES[c][1] - NODES[a][1]) * k);
    }
    return b.detach();
  });
  const fill = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    for (let g = 0; g < 3; g++) {
      const at = ARR[GLASS_NODES[g]];
      if (at === Infinity || front.value <= at) continue;
      const k = Math.min(1, (front.value - at) / 180);
      const r = glassRect(g);
      const h = (GLASS.h - 10) * k;
      const wob = Math.sin(clock.value * 6 + g) * 1.5 * amp;
      b.moveTo(r.x + 5, r.y + GLASS.h - 4 - h + wob);
      b.lineTo(r.x + GLASS.w - 5, r.y + GLASS.h - 4 - h - wob);
      b.lineTo(r.x + GLASS.w - 8, r.y + GLASS.h - 4);
      b.lineTo(r.x + 8, r.y + GLASS.h - 4);
      b.close();
    }
    return b.detach();
  });
  const drip = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    if (front.value > 0) return b.detach();
    const k = (clock.value * 0.8) % 1;
    b.addCircle(NODES[0][0], NODES[0][1] - 10 + k * 10, 2.5 * (1 - k));
    return b.detach();
  });
  const glassT = (g: number) => {
    'worklet';
    return shakeG.value === g ? shake.value * 5 : 0;
  };
  const t0 = useDerivedValue(() => [{ translateX: glassT(0) }]);
  const t1 = useDerivedValue(() => [{ translateX: glassT(1) }]);
  const t2 = useDerivedValue(() => [{ translateX: glassT(2) }]);
  const gts = [t0, t1, t2];

  return (
    <SceneView
      scene={scene}
      gesture={tap}
      label="A water tank feeds a maze of pipes leading down to three glasses, A, B and C. Some pipes are blocked by plugs."
      overlay={GLASS_NAMES.map((n, g) => (
        <SceneBox key={n} scene={scene} x={glassRect(g).x} y={glassRect(g).y + GLASS.h + 6} w={GLASS.w} h={26}>
          <SceneText size={18} color={violet.paper}>
            {n}
          </SceneText>
        </SceneBox>
      ))}
    >
      <VioletSky />
      {/* tank */}
      <Shape path={roundRect(130, 20, 100, 40, 10)} color="#3A3170" rimOpacity={0.4} />
      <Path path={roundRect(138, 30, 84, 22, 6)} color="#6EC6FF" opacity={0.5} />
      <Path path={roundRect(172, 58, 16, 12, 3)} color="#8C889E" />
      {/* pipes */}
      <Path path={PIPE_PATH} color="#4A4170" style="stroke" strokeWidth={12} strokeCap="round" strokeJoin="round" />
      <Path path={PIPE_PATH} color="#2A2350" style="stroke" strokeWidth={7} strokeCap="round" strokeJoin="round" />
      <Group opacity={0.5}>
        <Path path={water} color="#6EC6FF" style="stroke" strokeWidth={10} strokeCap="round">
          <BlurMask blur={5} style="normal" />
        </Path>
      </Group>
      <Path path={water} color="#7FD0FF" style="stroke" strokeWidth={6} strokeCap="round" />
      <Path path={drip} color="#7FD0FF" />
      {/* plugs */}
      <Path path={PLUGS} color={colors.rose} />
      <Path path={PLUGS} color="rgba(0,0,0,0.25)" style="stroke" strokeWidth={1} />
      {/* glasses */}
      {[0, 1, 2].map((g) => {
        const r = glassRect(g);
        return (
          <Group key={g} transform={gts[g]}>
            <Path path={`M ${r.x} ${r.y} L ${r.x + 6} ${r.y + GLASS.h} L ${r.x + GLASS.w - 6} ${r.y + GLASS.h} L ${r.x + GLASS.w} ${r.y}`} color="rgba(237,234,246,0.08)" />
            <Path path={`M ${r.x} ${r.y} L ${r.x + 6} ${r.y + GLASS.h} L ${r.x + GLASS.w - 6} ${r.y + GLASS.h} L ${r.x + GLASS.w} ${r.y}`} color="rgba(237,234,246,0.7)" style="stroke" strokeWidth={2} strokeJoin="round" />
          </Group>
        );
      })}
      <Path path={fill} color="#7FD0FF" opacity={0.85} />
      <Path path={burst.path} color="#BDE8FF" />
    </SceneView>
  );
}

export const level17: LevelDef = {
  id: 17,
  chapter: 2,
  title: 'Which Glass Fills First?',
  prompt: 'Which glass fills first?',
  hints: [
    'Water can’t pass a rose plug.',
    'Trace every open path from the tank. The straight drop isn’t open.',
    `Glass ${GLASS_NAMES[ANSWER]} fills first: water reaches it by the shortest open route. Tap glass ${GLASS_NAMES[ANSWER]}. (Touch only; visual-only: the pipe layout must be seen.)`,
  ],
  answer: `Glass ${GLASS_NAMES[ANSWER]}.`,
  capabilities: ['touch'],
  visualOnly: true,
  wrongLines: ['Follow the water, not your eyes.', 'Check the plugs again.', 'Trace from the tank down.'],
  idle: 'A drop gathers at the tank tap and falls; the empty glasses wait.',
  flourish: 'Water rushes through every open pipe, pooling in the right glass first with a splash.',
  Content: WhichGlass,
};
