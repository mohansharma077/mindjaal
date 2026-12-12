import { BlurMask, Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { colors, spring } from '../../theme';
import { ellipse, Glow, roundRect, Shape } from '../art';
import { VioletSky } from './common';

export const CAKE = { x: 180, y: 270, r: 110 };
/** Side view body: top ellipse centre y, body height. */
const SIDE = { top: 236, h: 110, ry: 26 };

/**
 * A swipe from a to b cuts the cake (top view) if it runs right across it,
 * close to the centre. Returns the cut's angle in [0, π), or null.
 */
export function topCutAngle(ax: number, ay: number, bx: number, by: number, cake?: { x: number; y: number; r: number }): number | null {
  'worklet';
  // Default inside the body: worklets don't capture names used only in parameter defaults.
  const c = cake ?? CAKE;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < c.r) return null;
  // distance from centre to the segment's line
  const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.y - ay) * dy) / (len * len)));
  const px = ax + dx * t;
  const py = ay + dy * t;
  if (Math.hypot(c.x - px, c.y - py) > c.r * 0.28) return null;
  // must start and end near or beyond the rim
  if (Math.hypot(ax - c.x, ay - c.y) < c.r * 0.7 || Math.hypot(bx - c.x, by - c.y) < c.r * 0.7) return null;
  let a = Math.atan2(dy, dx);
  if (a < 0) a += Math.PI;
  if (a >= Math.PI) a -= Math.PI;
  return a;
}

/** Smallest angle between two cut directions (lines, so modulo π). */
export function cutAngleGap(a: number, b: number): number {
  'worklet';
  const d = Math.abs(a - b) % Math.PI;
  return Math.min(d, Math.PI - d);
}

/** Pieces after `top` centred, distinct diameter cuts and `layers` horizontal cuts. */
export function cakePieces(top: number, layers: number): number {
  'worklet';
  return (top === 0 ? 1 : top * 2) * (layers + 1);
}

function BirthdayCake({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const cuts = useSharedValue<number[]>([]);
  const side = useSharedValue(0); // 0 top view … 1 side view
  const sideTarget = useSharedValue(0);
  const layerCut = useSharedValue(0);
  const fan = useSharedValue(0);
  const start = useSharedValue({ x: 0, y: 0 });
  const trail = useSharedValue({ ax: 0, ay: 0, bx: 0, by: 0, on: 0 });
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const swish = () => {
    host.audio.play('whoosh', { volume: 0.5, rate: 1.3 });
    host.haptics.tick();
  };
  const turn = () => {
    host.audio.play('whoosh', { volume: 0.35, rate: 0.8 });
    host.haptics.lowTick();
  };
  const wrong = (msg: string) => host.onWrong(undefined, msg);
  const solve = () => {
    host.audio.play('ding', { volume: 0.55 });
    host.haptics.crescendo();
    burst.burst(CAKE.x, SIDE.top - 30, { count: 40, speed: 150, life: 1.2, angle: -Math.PI / 2, spread: Math.PI * 1.4, gravity: 140 });
    setTimeout(() => host.onSolved(), 1900);
  };

  const pan = Gesture.Pan()
    .minDistance(12)
    .onBegin((e) => {
      const p = toScene(scene.frame.value, e.x, e.y);
      start.value = p;
    })
    .onUpdate((e) => {
      if (done.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      trail.value = { ax: start.value.x, ay: start.value.y, bx: p.x, by: p.y, on: 1 };
    })
    .onEnd((e) => {
      if (done.value) return;
      const a = start.value;
      const b = toScene(scene.frame.value, e.x, e.y);
      trail.value = { ...trail.value, on: 0 };
      if (sideTarget.value < 0.5) {
        const ang = topCutAngle(a.x, a.y, b.x, b.y);
        if (ang === null) {
          if (dist(a.x, a.y, CAKE.x, CAKE.y) < CAKE.r * 1.6) scheduleOnRN(wrong, 'That cut misses the middle. The pieces would never be equal.');
          return;
        }
        const list = cuts.value;
        if (list.length >= 2) {
          cuts.value = [];
          scheduleOnRN(wrong, 'A third cut from above makes six pieces, not eight. Fresh cake!');
          return;
        }
        for (const c of list) {
          if (cutAngleGap(c, ang) < 0.35) {
            scheduleOnRN(wrong, 'That’s nearly the same cut again.');
            return;
          }
        }
        cuts.value = [...list, ang];
        scheduleOnRN(swish);
      } else {
        const dx = Math.abs(b.x - a.x);
        const dy = Math.abs(b.y - a.y);
        const minX = Math.min(a.x, b.x);
        const maxX = Math.max(a.x, b.x);
        const midY = (a.y + b.y) / 2;
        if (dy > dx) {
          scheduleOnRN(wrong, 'From the side, that’s just another cut from the top.');
          return;
        }
        if (minX > CAKE.x - CAKE.r + 25 || maxX < CAKE.x + CAKE.r - 25 || midY < SIDE.top + 10 || midY > SIDE.top + SIDE.h - 6) {
          scheduleOnRN(wrong, 'Slice right through the cake, side to side.');
          return;
        }
        if (cuts.value.length < 2) {
          scheduleOnRN(wrong, `That makes ${cakePieces(cuts.value.length, 1)} pieces. Eight needs more cuts from above.`);
          return;
        }
        done.value = true;
        layerCut.value = midY;
        fan.value = withTiming(1, { duration: 1100, easing: Easing.out(Easing.back(1.4)) });
        scheduleOnRN(swish);
        scheduleOnRN(solve);
      }
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    const onCake =
      sideTarget.value < 0.5
        ? dist(p.x, p.y, CAKE.x, CAKE.y) < CAKE.r
        : p.x > CAKE.x - CAKE.r && p.x < CAKE.x + CAKE.r && p.y > SIDE.top - SIDE.ry && p.y < SIDE.top + SIDE.h + SIDE.ry;
    if (!onCake) return;
    sideTarget.value = sideTarget.value < 0.5 ? 1 : 0;
    side.value = withSpring(sideTarget.value, spring);
    scheduleOnRN(turn);
  });

  const gesture = Gesture.Race(pan, tap);

  // ----- drawing -----
  const topO = useDerivedValue(() => Math.max(0, 1 - side.value * 1.6));
  const sideO = useDerivedValue(() => Math.max(0, side.value * 1.6 - 0.6));
  const topT = useDerivedValue(() => [{ translateY: CAKE.y }, { scaleY: Math.max(0.05, 1 - side.value) }, { translateY: -CAKE.y }]);
  const cutLines = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    for (const a of cuts.value) {
      const dx = Math.cos(a) * (CAKE.r + 4);
      const dy = Math.sin(a) * (CAKE.r + 4);
      b.moveTo(CAKE.x - dx, CAKE.y - dy);
      b.lineTo(CAKE.x + dx, CAKE.y + dy);
    }
    return b.detach();
  });
  const trailPath = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const t = trail.value;
    if (t.on) {
      b.moveTo(t.ax, t.ay);
      b.lineTo(t.bx, t.by);
    }
    return b.detach();
  });
  const flame = useDerivedValue(() => 1 + 0.15 * Math.sin(clock.value * 9) * amp);
  const flameT = useDerivedValue(() => [{ translateY: SIDE.top - 32 }, { scaleY: flame.value }, { translateY: -(SIDE.top - 32) }]);

  // side view: upper and lower layers; on solve the upper layer lifts and the slices fan apart.
  const lift = useDerivedValue(() => -fan.value * 34);
  const upperT = useDerivedValue(() => [{ translateY: lift.value }]);
  const sliceGaps = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const n = cuts.value.length;
    if (n === 0) return b.detach();
    // centre cut visible from the side, plus fanned gaps once solved
    const offsets = fan.value > 0 ? [-55, 0, 55] : [0];
    for (const o of offsets) {
      const x = CAKE.x + o * fan.value + (o === 0 ? 0 : 0);
      b.moveTo(x, SIDE.top - SIDE.ry + 6);
      b.lineTo(x, SIDE.top + SIDE.h + 8);
    }
    return b.detach();
  });
  const layerY = useDerivedValue(() => (layerCut.value > 0 ? layerCut.value : -999));
  const layerLine = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    if (layerY.value > 0) {
      b.moveTo(CAKE.x - CAKE.r - 8, layerY.value);
      b.lineTo(CAKE.x + CAKE.r + 8, layerY.value);
    }
    return b.detach();
  });

  const rectPath = (y0: number, y1: number) => {
    'worklet';
    const b = Skia.PathBuilder.Make();
    b.moveTo(-50, y0);
    b.lineTo(410, y0);
    b.lineTo(410, y1);
    b.lineTo(-50, y1);
    b.close();
    return b.detach();
  };
  const upperClip = useDerivedValue(() => rectPath(-100, layerY.value > 0 ? layerY.value : 900));
  const lowerClip = useDerivedValue(() => rectPath(layerY.value > 0 ? layerY.value : 900, 900));

  const body = `M ${CAKE.x - CAKE.r} ${SIDE.top} L ${CAKE.x - CAKE.r} ${SIDE.top + SIDE.h} A ${CAKE.r} ${SIDE.ry} 0 0 0 ${CAKE.x + CAKE.r} ${SIDE.top + SIDE.h} L ${CAKE.x + CAKE.r} ${SIDE.top} Z`;
  const candles = [-50, -16, 18, 52];

  return (
    <SceneView scene={scene} gesture={gesture} label="A round birthday cake seen from above, with four candles. Tap the cake to turn it to a side view. Swipe across it to cut.">
      <VioletSky />
      {/* table */}
      <Path path={ellipse(180, 430, 200, 60)} color="#251E4A" />
      <Path path={ellipse(180, 424, 168, 44)} color="#EDE6FF" opacity={0.08} />

      {/* top view */}
      <Group opacity={topO} transform={topT}>
        <Path path={ellipse(CAKE.x, CAKE.y + 10, CAKE.r + 8, CAKE.r + 8)} color="#120E2A" opacity={0.5} />
        <Shape path={ellipse(CAKE.x, CAKE.y, CAKE.r, CAKE.r)} color="#F6C6D6" rimOpacity={0.4} />
        <Path path={ellipse(CAKE.x, CAKE.y, CAKE.r - 14, CAKE.r - 14)} color="#FFE3EC" />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <Circle key={i} cx={CAKE.x + Math.cos(a) * (CAKE.r - 7)} cy={CAKE.y + Math.sin(a) * (CAKE.r - 7)} r={5} color="#FF8FB0" />;
        })}
        {candles.map((o, i) => (
          <Circle key={i} cx={CAKE.x + o * 0.9} cy={CAKE.y + (i % 2 ? 22 : -22)} r={6} color={i % 2 ? '#A88BFF' : '#5EE6C0'} />
        ))}
        <Path path={cutLines} color="#7A3E58" style="stroke" strokeWidth={3} strokeCap="round" />
      </Group>

      {/* side view */}
      <Group opacity={sideO}>
        {/* lower half of the body (empty until the layer cut) */}
        <Group clip={lowerClip}>
          <Shape path={body} color="#E9A9C0" rimOpacity={0.35} />
          <Path path={roundRect(CAKE.x - CAKE.r, SIDE.top + 46, CAKE.r * 2, 12, 2)} color="#C0587E" opacity={0.6} />
        </Group>
        <Group transform={upperT}>
          <Group clip={upperClip}>
            <Shape path={body} color="#E9A9C0" rimOpacity={0.35} />
            <Path path={roundRect(CAKE.x - CAKE.r, SIDE.top + 46, CAKE.r * 2, 12, 2)} color="#C0587E" opacity={0.6} />
          </Group>
          <Path path={ellipse(CAKE.x, SIDE.top, CAKE.r, SIDE.ry)} color="#FFE3EC" />
          <Group transform={flameT}>
            {candles.map((o, i) => (
              <Group key={i}>
                <Path path={roundRect(CAKE.x + o - 3, SIDE.top - 30, 6, 26, 2)} color={i % 2 ? '#A88BFF' : '#5EE6C0'} />
                <Path path={ellipse(CAKE.x + o, SIDE.top - 36, 4, 7)} color="#FFC94D" />
              </Group>
            ))}
          </Group>
          <Glow cx={CAKE.x} cy={SIDE.top - 36} r={90} color="#FFC94D" opacity={0.25} blur={30} />
        </Group>
        <Path path={sliceGaps} color="#7A3E58" style="stroke" strokeWidth={3} strokeCap="round" />
        <Path path={layerLine} color="#7A3E58" style="stroke" strokeWidth={3} strokeCap="round" />
      </Group>

      <Path path={trailPath} color={colors.mist} style="stroke" strokeWidth={2.5} strokeCap="round" opacity={0.85}>
        <BlurMask blur={2} style="solid" />
      </Path>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level14: LevelDef = {
  id: 14,
  chapter: 2,
  title: 'Birthday Cake',
  prompt: 'Cut the cake into 8 equal pieces with only 3 cuts.',
  hints: [
    'You don’t have to cut only from above.',
    'Two crossing cuts make four pieces. What if every piece had a top and a bottom half?',
    'Swipe two crossing cuts through the centre, tap the cake to turn it to its side, then swipe one cut straight across the middle of its height. (Touch only.)',
  ],
  answer: 'Two crossing vertical cuts, then one horizontal cut through the middle layer.',
  capabilities: ['drag', 'touch'],
  wrongLines: ['That’s not eight equal pieces.', 'The birthday guest frowns at the uneven slice.', 'Try thinking in layers.'],
  idle: 'Candles flicker; the frosting glows softly on the violet table.',
  flourish: 'The top layer lifts, the slices fan apart into eight, and confetti sparks rise from the candles.',
  Content: BirthdayCake,
};
