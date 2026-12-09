import { Canvas, Group, Skia, type SkPath } from '@shopify/react-native-skia';
import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, type GestureType, type LegacyComposedGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';

/**
 * Every level scene is authored in a fixed 360×560 design space and scaled to
 * fit (centred). Backgrounds are drawn oversized so the scene stays full-bleed.
 */
export const DW = 360;
export const DH = 560;

export interface Frame {
  s: number;
  ox: number;
  oy: number;
}

export function toScene(f: Frame, x: number, y: number) {
  'worklet';
  return { x: (x - f.ox) / f.s, y: (y - f.oy) / f.s };
}

/** Window coordinates (e.g. a top-bar drag) to scene coordinates. */
export function windowToScene(scene: { frame: SharedValue<Frame>; origin: SharedValue<{ x: number; y: number }> }, x: number, y: number) {
  'worklet';
  const o = scene.origin.value;
  return toScene(scene.frame.value, x - o.x, y - o.y);
}

export function fromScene(f: Frame, x: number, y: number) {
  'worklet';
  return { x: x * f.s + f.ox, y: y * f.s + f.oy };
}

export interface SceneHandle {
  frame: SharedValue<Frame>;
  /** Window position of the scene view (for drags that start outside it, e.g. in the top bar). */
  origin: SharedValue<{ x: number; y: number }>;
  size: { w: number; h: number };
  onLayout: (e: LayoutChangeEvent) => void;
  transform: SharedValue<[{ translateX: number }, { translateY: number }, { scale: number }]>;
}

export function useScene(): SceneHandle {
  const frame = useSharedValue<Frame>({ s: 1, ox: 0, oy: 0 });
  const origin = useSharedValue({ x: 0, y: 0 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width: w, height: h } = e.nativeEvent.layout;
      const s = Math.min(w / DW, h / DH);
      frame.set({ s, ox: (w - DW * s) / 2, oy: (h - DH * s) / 2 });
      setSize({ w, h });
    },
    [frame],
  );
  const transform = useDerivedValue<[{ translateX: number }, { translateY: number }, { scale: number }]>(() => [
    { translateX: frame.value.ox },
    { translateY: frame.value.oy },
    { scale: frame.value.s },
  ]);
  return { frame, origin, size, onLayout, transform };
}

interface SceneViewProps {
  scene: SceneHandle;
  gesture?: GestureType | LegacyComposedGesture;
  /** Accessibility description of the scene for TalkBack. */
  label: string;
  children: React.ReactNode;
  /** RN views layered above the canvas, in view coordinates. */
  overlay?: React.ReactNode;
}

export function SceneView({ scene, gesture, label, children, overlay }: SceneViewProps) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const { onLayout: layout, origin } = scene;
  const onLayout = (e: LayoutChangeEvent) => {
    layout(e);
    // window position, for drags that start outside the scene (top-bar icons)
    ref.current?.measureInWindow((x, y) => origin.set({ x, y }));
  };
  const body = (
    <View ref={ref} style={StyleSheet.absoluteFill} onLayout={onLayout} accessible accessibilityLabel={label} collapsable={false}>
      {scene.size.w > 0 && (
        <Canvas style={StyleSheet.absoluteFill}>
          <Group transform={scene.transform}>{children}</Group>
        </Canvas>
      )}
      {overlay}
    </View>
  );
  return gesture ? <GestureDetector gesture={gesture}>{body}</GestureDetector> : body;
}

/**
 * Scene clock in seconds. Stops while `frozen` (paused / hint open / solved).
 */
export function useSceneClock(frozen?: SharedValue<boolean>): SharedValue<number> {
  const t = useSharedValue(0);
  useFrameCallback((info) => {
    if (frozen?.value) return;
    const dt = Math.min(info.timeSincePreviousFrame ?? 16, 50) / 1000;
    t.value = t.value + dt;
  });
  return t;
}

type Num = number | SharedValue<number>;

function read(v: Num | undefined, fallback: number): number {
  'worklet';
  if (v === undefined) return fallback;
  return typeof v === 'number' ? v : v.value;
}

/**
 * An RN view placed in scene (design) coordinates, scaled with the scene.
 * Use it inside SceneView's `overlay` for real text (numbers, signs, words)
 * so typography matches the UI fonts. Purely visual: touches go to the
 * scene's gesture, which hit-tests in scene space.
 */
export function SceneBox({
  scene,
  x,
  y,
  w,
  h,
  opacity,
  rotate,
  scale,
  children,
  style,
}: {
  scene: SceneHandle;
  x: Num;
  y: Num;
  w: number;
  h: number;
  opacity?: Num;
  /** Radians, around the box centre. */
  rotate?: Num;
  scale?: Num;
  children?: React.ReactNode;
  style?: object;
}) {
  const st = useAnimatedStyle(() => {
    const f = scene.frame.value;
    const k = read(scale, 1);
    return {
      opacity: read(opacity, 1),
      transform: [
        { translateX: f.ox + (read(x, 0) + w / 2) * f.s - w / 2 },
        { translateY: f.oy + (read(y, 0) + h / 2) * f.s - h / 2 },
        { scale: f.s * k },
        { rotate: `${read(rotate, 0)}rad` },
      ],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: w, height: h, alignItems: 'center', justifyContent: 'center' }, style, st]}>
      {children}
    </Animated.View>
  );
}

export function hash(n: number): number {
  'worklet';
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

interface Burst {
  x: number;
  y: number;
  t0: number;
  n: number;
  speed: number;
  spread: number;
  angle: number;
  gravity: number;
  life: number;
  size: number;
  seed: number;
}

export interface BurstOptions {
  count?: number;
  speed?: number;
  /** Radians of spread around `angle` (2π = all directions). */
  spread?: number;
  angle?: number;
  gravity?: number;
  life?: number;
  size?: number;
}

/**
 * Analytic particle bursts: each burst stores only its launch parameters and
 * positions are computed from the clock, so nothing is mutated per frame.
 */
export function useParticles(clock: SharedValue<number>) {
  const bursts = useSharedValue<Burst[]>([]);
  const path = useDerivedValue<SkPath>(() => {
    const p = Skia.PathBuilder.Make();
    const now = clock.value;
    const list = bursts.value;
    for (let b = 0; b < list.length; b++) {
      const B = list[b];
      const age = now - B.t0;
      if (age < 0 || age > B.life) continue;
      const k = age / B.life;
      for (let i = 0; i < B.n; i++) {
        const r1 = hash(B.seed + i * 7.13);
        const r2 = hash(B.seed + i * 3.71 + 1.3);
        const ang = B.angle + (r1 - 0.5) * B.spread;
        const sp = B.speed * (0.35 + 0.65 * r2);
        const x = B.x + Math.cos(ang) * sp * age;
        const y = B.y + Math.sin(ang) * sp * age + 0.5 * B.gravity * age * age;
        const r = B.size * (1 - k) * (0.5 + r2);
        if (r > 0.1) p.addCircle(x, y, r);
      }
    }
    return p.detach();
  });

  const burst = useCallback(
    (x: number, y: number, o: BurstOptions = {}) => {
      const now = clock.get();
      const next: Burst = {
        x,
        y,
        t0: now,
        n: o.count ?? 24,
        speed: o.speed ?? 140,
        spread: o.spread ?? Math.PI * 2,
        angle: o.angle ?? 0,
        gravity: o.gravity ?? 0,
        life: o.life ?? 0.9,
        size: o.size ?? 3,
        seed: Math.random() * 1000,
      };
      bursts.set([...bursts.get().filter((b) => now - b.t0 < b.life), next]);
    },
    [bursts, clock],
  );

  return { path, burst };
}
