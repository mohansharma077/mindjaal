import { BlurMask, Canvas, Circle, Group, LinearGradient, Path, RadialGradient, Rect, Skia, vec } from '@shopify/react-native-skia';
import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { useDerivedValue, useFrameCallback, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useGame } from '../state/store';
import { chapterHues, colors, type ChapterId } from '../theme';
import { hash } from '../engine/scene';

interface Props {
  chapter?: ChapterId;
  /** Optional touch point (window coords) that makes nearby threads sway. */
  touch?: SharedValue<{ x: number; y: number; active: number }>;
  /** 0..1 how visible the threads are. */
  intensity?: number;
}

const THREADS = 7;
const DUST = 46;

/**
 * The breathing background behind every menu: a deep night gradient tinted
 * by the chapter hue, slow drifting dust and long golden threads that sway.
 * (AGSL shader backgrounds replace the gradient in Milestone 4.)
 */
export function AmbientNet({ chapter = 1, touch, intensity = 1 }: Props) {
  const { width: w, height: h } = useWindowDimensions();
  const reduced = useGame((s) => s.settings.reducedMotion);
  const hue = chapterHues[chapter];
  const t = useSharedValue(0);
  const fade = useSharedValue(0);

  useEffect(() => {
    fade.value = withTiming(intensity, { duration: 1200 });
  }, [intensity, fade]);

  useFrameCallback((f) => {
    if (reduced) return;
    t.value += Math.min(f.timeSincePreviousFrame ?? 16, 50) / 1000;
  });

  const threads = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const time = t.value;
    const tx = touch?.value.x ?? -9999;
    const ty = touch?.value.y ?? -9999;
    const ta = touch?.value.active ?? 0;
    for (let i = 0; i < THREADS; i++) {
      const r = hash(i + 3.1);
      const y0 = h * (0.08 + 0.84 * hash(i + 0.7));
      const y1 = h * (0.08 + 0.84 * hash(i + 9.2));
      const segs = 14;
      for (let k = 0; k <= segs; k++) {
        const u = k / segs;
        const x = -30 + (w + 60) * u;
        let y = y0 + (y1 - y0) * u;
        y += Math.sin(u * Math.PI) * (18 + 26 * r) * Math.sin(time * (0.18 + 0.1 * r) + i * 1.7);
        if (ta > 0) {
          const dx = x - tx;
          const dy = y - ty;
          const d2 = dx * dx + dy * dy;
          const push = ta * 38 * Math.exp(-d2 / (2 * 70 * 70));
          y += dy >= 0 ? push : -push;
        }
        if (k === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
    }
    return p.detach();
  });

  const dust = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const time = t.value;
    for (let i = 0; i < DUST; i++) {
      const sx = hash(i * 1.37);
      const sy = hash(i * 2.11 + 4);
      const vx = (hash(i * 5.3) - 0.5) * 9;
      const vy = -4 - hash(i * 7.7) * 7;
      let x = (sx * w + vx * time) % w;
      let y = (sy * h + vy * time) % h;
      if (x < 0) x += w;
      if (y < 0) y += h;
      const tw = 0.5 + 0.5 * Math.sin(time * (0.6 + hash(i) * 1.2) + i);
      p.addCircle(x, y, 0.6 + 1.3 * tw * hash(i * 9.1));
    }
    return p.detach();
  });

  const threadOpacity = useDerivedValue(() => 0.22 * fade.value);
  const glowOpacity = useDerivedValue(() => 0.5 * fade.value);

  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Rect x={0} y={0} width={w} height={h}>
        <LinearGradient start={vec(0, 0)} end={vec(0, h)} colors={[hue.top, colors.ink, hue.bottom]} positions={[0, 0.55, 1]} />
      </Rect>
      <Circle cx={w * 0.78} cy={h * 0.12} r={w * 0.7} opacity={0.18}>
        <RadialGradient c={vec(w * 0.78, h * 0.12)} r={w * 0.7} colors={[hue.glow, 'transparent']} />
      </Circle>
      <Group opacity={glowOpacity}>
        <Path path={threads} color={colors.gold} style="stroke" strokeWidth={3}>
          <BlurMask blur={6} style="normal" />
        </Path>
      </Group>
      <Group opacity={threadOpacity}>
        <Path path={threads} color={colors.gold} style="stroke" strokeWidth={1} />
      </Group>
      <Path path={dust} color={colors.mist} opacity={0.5} />
    </Canvas>
  );
}
