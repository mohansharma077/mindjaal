import { BlurMask, Canvas, Circle, Group, Path, RadialGradient, vec } from '@shopify/react-native-skia';
import React, { useEffect } from 'react';
import { useDerivedValue, useFrameCallback, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import type { SpindleMood } from '../game/spindleMood';
import { useGame } from '../state/store';
import { colors } from '../theme';

export type { SpindleMood } from '../game/spindleMood';

/**
 * Spindle: the tiny weaver spider who made the net. Drawn in code on a 120×160
 * grid: she hangs from a golden thread, sways, blinks and waves a leg.
 *
 * `drop` (0..1) lowers her down her thread (for entrances).
 * `mood` changes her face and body: giggle (wrong taps), cheer (solves),
 * sleep (idle), point (up and to the right, at the hint button).
 */
export function Spindle({
  size = 120,
  drop,
  wave = true,
  mood = 'calm',
}: {
  size?: number;
  drop?: SharedValue<number>;
  wave?: boolean;
  mood?: SpindleMood;
}) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const t = useSharedValue(0);
  useFrameCallback((f) => {
    if (reduced) return;
    t.value += Math.min(50, f.timeSincePreviousFrame ?? 16) / 1000;
  });

  // one weight per mood, cross-faded so expressions blend instead of snapping
  const giggle = useSharedValue(0);
  const cheer = useSharedValue(0);
  const sleep = useSharedValue(0);
  const point = useSharedValue(0);
  useEffect(() => {
    const to = (on: boolean) => withTiming(on ? 1 : 0, { duration: mood === 'sleep' ? 700 : 220 });
    giggle.set(to(mood === 'giggle'));
    cheer.set(to(mood === 'cheer'));
    sleep.set(to(mood === 'sleep'));
    point.set(to(mood === 'point'));
  }, [mood, giggle, cheer, sleep, point]);

  const k = size / 120;
  const h = 160 * k;

  const hang = useDerivedValue(() => (drop ? drop.value : 1));
  const bodyY = useDerivedValue(() => {
    const idle = Math.sin(t.value * 1.3) * 2 * (1 - sleep.value);
    const doze = sleep.value * (6 + Math.sin(t.value * 1.1) * 1.4); // droops and breathes
    const hop = cheer.value * Math.abs(Math.sin(t.value * 7)) * 10;
    const chuckle = giggle.value * Math.abs(Math.sin(t.value * 16)) * 3;
    return 30 + hang.value * 70 + idle + doze - hop - chuckle;
  });
  const bodyX = useDerivedValue(() => 60 + Math.sin(t.value * 26) * 1.6 * giggle.value);
  const sway = useDerivedValue(() => Math.sin(t.value * 0.9) * 0.06 * (1 - sleep.value * 0.7));
  const rig = useDerivedValue(() => [{ scale: k }, { translateX: 60 }, { rotate: sway.value }, { translateX: -60 }]);
  const body = useDerivedValue(() => [{ translateX: bodyX.value }, { translateY: bodyY.value }, { rotate: sleep.value * 0.12 }]);
  const threadPath = useDerivedValue(() => `M 60 -10 L ${bodyX.value} ${bodyY.value - 16}`);

  // eyes: open (blinking), happy arcs (^ ^), or closed and sleepy
  const lid = useDerivedValue(() => {
    const c = t.value % 3.6;
    return c < 0.12 ? 1 - Math.abs(c - 0.06) / 0.06 : 0;
  });
  const happy = useDerivedValue(() => Math.max(giggle.value, cheer.value));
  const openEyes = useDerivedValue(() => Math.max(0, 1 - happy.value - sleep.value));
  const eyeRy = useDerivedValue(() => 6.5 * (1 - lid.value * 0.9));
  const leftEye = useDerivedValue(() => eye(-5.5, -8, eyeRy.value));
  const rightEye = useDerivedValue(() => eye(5.5, -8, eyeRy.value));
  // pupils glance up-right when she points at the hint
  const pupils = useDerivedValue(() => [{ translateX: point.value * 1.4 }, { translateY: -point.value * 1.6 }]);
  const smileO = useDerivedValue(() => 1 - happy.value);
  const blushO = useDerivedValue(() => 0.45 + happy.value * 0.4);

  // the front-right leg: waves hello, throws itself up in a cheer, or points
  const waveA = useDerivedValue(() => {
    const hello = wave ? -0.5 + Math.sin(t.value * 5) * 0.35 : 0;
    const rest = 1 - cheer.value - point.value - sleep.value;
    return hello * Math.max(0, rest) + cheer.value * (-1.35 + Math.sin(t.value * 12) * 0.4) + point.value * (-1.25 + Math.sin(t.value * 3) * 0.08) + sleep.value * 0.3;
  });
  const waveLeg = useDerivedValue(() => leg(1, waveA.value));
  // in a cheer the front-left leg goes up too
  const cheerLeg = useDerivedValue(() => leg(-1, -1.35 + Math.sin(t.value * 12 + 1.6) * 0.4));
  const cheerLegO = cheer;
  const restLegO = useDerivedValue(() => 1 - cheer.value);

  // floating z's while she sleeps
  const z = (i: number) => {
    'worklet';
    const age = (t.value * 0.45 + i / 3) % 1;
    return { age, x: 18 + age * 16, y: -22 - age * 30, s: 3 + age * 3 };
  };
  const zPath = (i: number) => {
    'worklet';
    const { x, y, s } = z(i);
    return `M ${x} ${y} h ${s} l ${-s} ${s * 1.1} h ${s}`;
  };
  const z0 = useDerivedValue(() => zPath(0));
  const z1 = useDerivedValue(() => zPath(1));
  const z2 = useDerivedValue(() => zPath(2));
  const z0o = useDerivedValue(() => sleep.value * (1 - z(0).age));
  const z1o = useDerivedValue(() => sleep.value * (1 - z(1).age));
  const z2o = useDerivedValue(() => sleep.value * (1 - z(2).age));

  // cheer sparkles twinkle around her
  const sparkO = useDerivedValue(() => cheer.value * (0.5 + 0.5 * Math.sin(t.value * 9)));
  const sparkO2 = useDerivedValue(() => cheer.value * (0.5 + 0.5 * Math.sin(t.value * 9 + 2)));

  // the six legs that never move (the front pair can wave or cheer)
  const legs = [
    'M -13 2 Q -32 -2 -42 -12',
    'M -13 6 Q -32 12 -40 24',
    'M -11 10 Q -24 24 -26 38',
    'M 13 2 Q 32 -2 42 -12',
    'M 13 6 Q 32 12 40 24',
    'M 11 10 Q 24 24 26 38',
  ].join(' ');
  const frontLeft = 'M -12 -2 Q -28 -16 -34 -30';

  return (
    <Canvas style={{ width: size, height: h }} pointerEvents="none">
      <Group transform={rig}>
        <Path path={threadPath} color={colors.gold} style="stroke" strokeWidth={1.2} opacity={0.85} />
        <Group transform={body}>
          {/* glow */}
          <Circle cx={0} cy={4} r={34} color={colors.gold} opacity={0.12}>
            <BlurMask blur={14} style="normal" />
          </Circle>
          <Path path={legs} color="#2A2350" style="stroke" strokeWidth={3.4} strokeCap="round" />
          <Path path={legs} color={colors.gold} style="stroke" strokeWidth={1} strokeCap="round" opacity={0.6} />
          <Group opacity={restLegO}>
            <Path path={frontLeft} color="#2A2350" style="stroke" strokeWidth={3.4} strokeCap="round" />
            <Path path={frontLeft} color={colors.gold} style="stroke" strokeWidth={1} strokeCap="round" opacity={0.6} />
          </Group>
          <Group opacity={cheerLegO}>
            <Path path={cheerLeg} color="#2A2350" style="stroke" strokeWidth={3.4} strokeCap="round" />
            <Path path={cheerLeg} color={colors.gold} style="stroke" strokeWidth={1} strokeCap="round" opacity={0.6} />
          </Group>
          <Path path={waveLeg} color="#2A2350" style="stroke" strokeWidth={3.4} strokeCap="round" />
          <Path path={waveLeg} color={colors.gold} style="stroke" strokeWidth={1} strokeCap="round" opacity={0.6} />
          {/* abdomen */}
          <Circle cx={0} cy={16} r={17}>
            <RadialGradient c={vec(-5, 8)} r={22} colors={['#4A3F86', '#1E1940']} />
          </Circle>
          <Path path="M -6 10 Q 0 16 6 10 M -5 18 Q 0 23 5 18" color={colors.gold} style="stroke" strokeWidth={1.2} opacity={0.7} strokeCap="round" />
          {/* head */}
          <Circle cx={0} cy={-6} r={14}>
            <RadialGradient c={vec(-4, -12)} r={18} colors={['#5B4FA0', '#2A2350']} />
          </Circle>
          <Circle cx={0} cy={-6} r={14} color={colors.gold} style="stroke" strokeWidth={0.8} opacity={0.6} />
          {/* eyes */}
          <Group opacity={openEyes}>
            <Path path={leftEye} color="#FFFFFF" />
            <Path path={rightEye} color="#FFFFFF" />
            <Group transform={pupils}>
              <Circle cx={-5} cy={-7.5} r={2.8} color="#140F2E" />
              <Circle cx={6} cy={-7.5} r={2.8} color="#140F2E" />
              <Circle cx={-4} cy={-9} r={1} color="#FFFFFF" />
              <Circle cx={7} cy={-9} r={1} color="#FFFFFF" />
            </Group>
          </Group>
          <Path path="M -9 -6.5 Q -5.5 -12 -2 -6.5 M 2 -6.5 Q 5.5 -12 9 -6.5" color="#FFFFFF" style="stroke" strokeWidth={2} strokeCap="round" opacity={happy} />
          <Path path="M -9 -7.5 Q -5.5 -4.5 -2 -7.5 M 2 -7.5 Q 5.5 -4.5 9 -7.5" color="#FFFFFF" style="stroke" strokeWidth={1.6} strokeCap="round" opacity={sleep} />
          {/* mouth: a small smile, or wide open with laughter */}
          <Path path="M -3 0 Q 0 2.6 3 0" color={colors.gold} style="stroke" strokeWidth={1.2} strokeCap="round" opacity={smileO} />
          <Path path="M -4.5 -0.5 Q 0 7 4.5 -0.5 Z" color="#140F2E" opacity={happy} />
          <Path path="M -2.6 2.6 Q 0 4.6 2.6 2.6" color={colors.rose} style="stroke" strokeWidth={1.4} strokeCap="round" opacity={happy} />
          <Circle cx={-9} cy={-1} r={2} color={colors.rose} opacity={blushO} />
          <Circle cx={9} cy={-1} r={2} color={colors.rose} opacity={blushO} />
          {/* giggle ticks either side of her head */}
          <Path path="M -19 -14 l -5 -3 M -20 -8 l -6 0 M 19 -14 l 5 -3 M 20 -8 l 6 0" color={colors.gold} style="stroke" strokeWidth={1.4} strokeCap="round" opacity={giggle} />
          {/* sparkles */}
          <Path path={star(-30, -34, 4)} color={colors.gold} opacity={sparkO} />
          <Path path={star(32, -40, 3.2)} color={colors.mint} opacity={sparkO2} />
          <Path path={star(-36, 8, 2.6)} color={colors.mint} opacity={sparkO2} />
          {/* z z z */}
          <Path path={z0} color={colors.mist} style="stroke" strokeWidth={1.4} strokeJoin="round" opacity={z0o} />
          <Path path={z1} color={colors.mist} style="stroke" strokeWidth={1.4} strokeJoin="round" opacity={z1o} />
          <Path path={z2} color={colors.mist} style="stroke" strokeWidth={1.4} strokeJoin="round" opacity={z2o} />
        </Group>
      </Group>
    </Canvas>
  );
}

/** A front leg raised at angle `a` on side `side` (1 right, −1 left). */
function leg(side: number, a: number) {
  'worklet';
  const x1 = 14 + Math.cos(-0.9 + a) * 16;
  const y1 = -4 + Math.sin(-0.9 + a) * 16;
  return `M ${12 * side} -2 Q ${x1 * side} ${y1 - 6} ${(x1 + 8) * side} ${y1 - 12}`;
}

function eye(cx: number, cy: number, r: number) {
  'worklet';
  const ry = Math.max(0.4, r);
  return `M ${cx - 4.5} ${cy} A 4.5 ${ry} 0 1 0 ${cx + 4.5} ${cy} A 4.5 ${ry} 0 1 0 ${cx - 4.5} ${cy} Z`;
}

/** A four-point sparkle centred on (x, y). */
function star(x: number, y: number, r: number) {
  const q = r * 0.3;
  return `M ${x} ${y - r} L ${x + q} ${y - q} L ${x + r} ${y} L ${x + q} ${y + q} L ${x} ${y + r} L ${x - q} ${y + q} L ${x - r} ${y} L ${x - q} ${y - q} Z`;
}
