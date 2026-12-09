import { BlurMask, Canvas, Circle, Group, Path, RadialGradient, vec } from '@shopify/react-native-skia';
import React from 'react';
import { useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useGame } from '../state/store';
import { colors } from '../theme';

/**
 * Spindle: the tiny weaver spider who made the net. Drawn in code on a 120×160
 * grid: she hangs from a golden thread, sways, blinks and waves a leg.
 *
 * `drop` (0..1) lowers her down her thread (for entrances).
 */
export function Spindle({ size = 120, drop, wave = true }: { size?: number; drop?: SharedValue<number>; wave?: boolean }) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const t = useSharedValue(0);
  useFrameCallback((f) => {
    if (reduced) return;
    t.value += Math.min(50, f.timeSincePreviousFrame ?? 16) / 1000;
  });
  const k = size / 120;
  const h = 160 * k;

  const hang = useDerivedValue(() => (drop ? drop.value : 1));
  const bodyY = useDerivedValue(() => 30 + hang.value * 70 + Math.sin(t.value * 1.3) * 2);
  const sway = useDerivedValue(() => Math.sin(t.value * 0.9) * 0.06);
  const rig = useDerivedValue(() => [{ scale: k }, { translateX: 60 }, { rotate: sway.value }, { translateX: -60 }]);
  const body = useDerivedValue(() => [{ translateX: 60 }, { translateY: bodyY.value }]);
  const threadPath = useDerivedValue(() => `M 60 -10 L 60 ${bodyY.value - 16}`);
  // blink every ~3.5 s
  const lid = useDerivedValue(() => {
    const c = t.value % 3.6;
    return c < 0.12 ? 1 - Math.abs(c - 0.06) / 0.06 : 0;
  });
  const eyeRy = useDerivedValue(() => 6.5 * (1 - lid.value * 0.9));
  const leftEye = useDerivedValue(() => eye(-5.5, -8, eyeRy.value));
  const rightEye = useDerivedValue(() => eye(5.5, -8, eyeRy.value));
  // one front leg waves hello
  const waveA = useDerivedValue(() => (wave ? -0.5 + Math.sin(t.value * 5) * 0.35 : 0));
  const waveLeg = useDerivedValue(() => {
    const a = waveA.value;
    const x1 = 14 + Math.cos(-0.9 + a) * 16;
    const y1 = -4 + Math.sin(-0.9 + a) * 16;
    return `M 12 -2 Q ${x1} ${y1 - 6} ${x1 + 8} ${y1 - 12}`;
  });

  // seven resting legs (four left, three right; the eighth waves)
  const legs = [
    'M -12 -2 Q -28 -16 -34 -30',
    'M -13 2 Q -32 -2 -42 -12',
    'M -13 6 Q -32 12 -40 24',
    'M -11 10 Q -24 24 -26 38',
    'M 13 2 Q 32 -2 42 -12',
    'M 13 6 Q 32 12 40 24',
    'M 11 10 Q 24 24 26 38',
  ].join(' ');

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
          <Group>
            <Path path={leftEye} color="#FFFFFF" />
            <Path path={rightEye} color="#FFFFFF" />
            <Circle cx={-5} cy={-7.5} r={2.8} color="#140F2E" />
            <Circle cx={6} cy={-7.5} r={2.8} color="#140F2E" />
            <Circle cx={-4} cy={-9} r={1} color="#FFFFFF" />
            <Circle cx={7} cy={-9} r={1} color="#FFFFFF" />
          </Group>
          {/* smile and blush */}
          <Path path="M -3 0 Q 0 2.6 3 0" color={colors.gold} style="stroke" strokeWidth={1.2} strokeCap="round" />
          <Circle cx={-9} cy={-1} r={2} color={colors.rose} opacity={0.45} />
          <Circle cx={9} cy={-1} r={2} color={colors.rose} opacity={0.45} />
        </Group>
      </Group>
    </Canvas>
  );
}

function eye(cx: number, cy: number, r: number) {
  'worklet';
  const ry = Math.max(0.4, r);
  return `M ${cx - 4.5} ${cy} A 4.5 ${ry} 0 1 0 ${cx + 4.5} ${cy} A 4.5 ${ry} 0 1 0 ${cx - 4.5} ${cy} Z`;
}
