import { BlurMask, Circle, Group, LinearGradient, Path, Rect, Skia, vec, type SkPath } from '@shopify/react-native-skia';
import React from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { DH, DW, hash } from '../engine/scene';
import { colors } from '../theme';

/**
 * Shared illustration language for level scenes: soft gradients, one light
 * direction (top-right), two-tone shading and a thin gold rim light.
 */
export const RIM = 'rgba(242,193,78,0.75)';

/** Oversized gradient so the scene stays full-bleed beyond the design box. */
export function Sky({ top, bottom, opacity }: { top: string; bottom: string; opacity?: number | SharedValue<number> }) {
  return (
    <Rect x={-DW} y={-DH} width={DW * 3} height={DH * 3} opacity={opacity}>
      <LinearGradient start={vec(0, -40)} end={vec(0, DH)} colors={[top, bottom]} />
    </Rect>
  );
}

export function Ground({ y, color, top }: { y: number; color: string; top?: string }) {
  return (
    <Rect x={-DW} y={y} width={DW * 3} height={DH * 2}>
      <LinearGradient start={vec(0, y)} end={vec(0, y + 160)} colors={[top ?? color, color]} />
    </Rect>
  );
}

/** A filled shape plus its rim light (a thin gold stroke). */
export function Shape({
  path,
  color,
  rim = true,
  rimOpacity = 0.55,
  children,
}: {
  path: string | SkPath | SharedValue<SkPath>;
  color: string;
  rim?: boolean;
  rimOpacity?: number;
  children?: React.ReactNode;
}) {
  return (
    <Group>
      <Path path={path} color={color}>
        {children}
      </Path>
      {rim && <Path path={path} color={RIM} style="stroke" strokeWidth={1.2} opacity={rimOpacity} />}
    </Group>
  );
}

export function Glow({ cx, cy, r, color, opacity = 1, blur = 18 }: {
  cx: number | SharedValue<number>;
  cy: number | SharedValue<number>;
  r: number | SharedValue<number>;
  color: string;
  opacity?: number | SharedValue<number>;
  blur?: number;
}) {
  return (
    <Circle cx={cx} cy={cy} r={r} color={color} opacity={opacity}>
      <BlurMask blur={blur} style="normal" />
    </Circle>
  );
}

/** Twinkling star field drawn from the scene clock. */
export function Stars({ clock, opacity, count = 40, area = { x: 0, y: 0, w: DW, h: 300 } }: {
  clock: SharedValue<number>;
  opacity: number | SharedValue<number>;
  count?: number;
  area?: { x: number; y: number; w: number; h: number };
}) {
  const path = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const t = clock.value;
    for (let i = 0; i < count; i++) {
      const x = area.x + hash(i * 3.3) * area.w;
      const y = area.y + hash(i * 7.9 + 2) * area.h;
      const tw = 0.55 + 0.45 * Math.sin(t * (0.8 + hash(i) * 2) + i * 2.1);
      p.addCircle(x, y, (0.6 + hash(i * 1.7) * 1.4) * tw);
    }
    return p.detach();
  });
  return (
    <Group opacity={opacity}>
      <Path path={path} color={colors.mist} />
    </Group>
  );
}

/** Rounded blob path helper: an ellipse as an SVG path string. */
export function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  'worklet';
  return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
}

export function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  'worklet';
  return `M ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + h - r} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
}
