import { BlurMask, Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withDelay, withTiming, Easing } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { recogniseRectangle, type Pt } from '../../game/geometry';
import { colors } from '../../theme';
import { Shape, Sky, ellipse } from '../art';

const CAGE = { x: 100, y: 200, w: 160, h: 220 };
const BARS = Array.from({ length: 9 }, (_, i) => CAGE.x + 8 + i * 18);
const BIRD = { x: 180, y: 372 };

/** True if a recognised rectangle actually cuts through the cage bars. */
export function cutsCage(box: { x: number; y: number; w: number; h: number }): boolean {
  const inside =
    box.x >= CAGE.x - 24 && box.x + box.w <= CAGE.x + CAGE.w + 24 && box.y >= CAGE.y - 30 && box.y + box.h <= CAGE.y + CAGE.h + 24;
  const barsCut = BARS.filter((bx) => bx > box.x && bx < box.x + box.w).length;
  return inside && barsCut >= 2;
}

function CagedBird({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const feathers = useParticles(clock);
  const points = useSharedValue<Pt[]>([]);
  const stroke = useSharedValue(0); // fades the drawn line after release
  const cut = useSharedValue({ x: -200, y: -200, w: 0, h: 0 });
  const fall = useSharedValue(0);
  const fly = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const evaluate = (pts: Pt[], vx: number, vy: number) => {
    if (done.value) return;
    const box = recogniseRectangle(pts, 44);
    if (box && cutsCage(box)) {
      done.value = true;
      cut.value = box;
      host.audio.play('spark', { volume: 0.7 });
      host.haptics.heavy();
      fall.value = withDelay(150, withTiming(1, { duration: 900, easing: Easing.in(Easing.quad) }));
      fly.value = withDelay(900, withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.cubic) }));
      setTimeout(() => {
        host.audio.play('pluck', { rate: 2, volume: 0.6 });
        feathers.burst(box.x + box.w / 2, box.y + box.h / 2, { count: 14, speed: 60, life: 1.4, size: 2.5, gravity: 40 });
      }, 1000);
      setTimeout(() => host.onSolved(), 2500);
      return;
    }
    // Long scribbles get a witty nudge; tiny taps are ignored.
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (len > 120) host.onWrong({ x: vx, y: vy }, box ? 'Nice rectangle! Now draw it over the bars.' : undefined);
  };
  const tapCage = (x: number, y: number) => host.onWrong({ x, y });

  const draw = Gesture.Pan()
    .minDistance(2)
    .onBegin((e) => {
      if (done.value) return;
      stroke.value = 1;
      points.value = [toScene(scene.frame.value, e.x, e.y)];
    })
    .onUpdate((e) => {
      if (done.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      const arr = points.value;
      const last = arr[arr.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 3) points.value = [...arr, p];
    })
    .onFinalize((e) => {
      if (done.value) return;
      stroke.value = withTiming(0, { duration: 600 });
      scheduleOnRN(evaluate, points.value, e.x, e.y);
    });

  const tap = Gesture.Tap().onEnd((e) => {
    const p = toScene(scene.frame.value, e.x, e.y);
    if (!done.value && p.x > CAGE.x && p.x < CAGE.x + CAGE.w && p.y > CAGE.y - 50 && p.y < CAGE.y + CAGE.h) scheduleOnRN(tapCage, e.x, e.y);
  });

  const gesture = Gesture.Race(draw, tap);

  const strokePath = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const arr = points.value;
    for (let i = 0; i < arr.length; i++) {
      if (i === 0) p.moveTo(arr[i].x, arr[i].y);
      else p.lineTo(arr[i].x, arr[i].y);
    }
    return p.detach();
  });

  let barsPath = '';
  for (const x of BARS) barsPath += `M ${x} ${CAGE.y} L ${x} ${CAGE.y + CAGE.h} `;
  barsPath += `M ${CAGE.x} ${CAGE.y + 70} L ${CAGE.x + CAGE.w} ${CAGE.y + 70} M ${CAGE.x} ${CAGE.y + 150} L ${CAGE.x + CAGE.w} ${CAGE.y + 150}`;

  const clipRect = useDerivedValue(() => ({ x: cut.value.x, y: cut.value.y, width: cut.value.w, height: cut.value.h }));
  const fallT = useDerivedValue(() => [
    { translateY: fall.value * 260 },
    { translateX: fall.value * 30 },
    { rotate: fall.value * 0.5 },
  ]);
  const fallO = useDerivedValue(() => 1 - fall.value);
  const birdT = useDerivedValue(() => {
    const f = fly.value;
    const hop = Math.abs(Math.sin(clock.value * 2.4)) * 3 * amp * (1 - f);
    const doorX = cut.value.x + cut.value.w / 2;
    const doorY = cut.value.y + cut.value.h / 2;
    const k1 = Math.min(1, f * 2.5); // hop to the door
    const k2 = Math.max(0, (f - 0.4) / 0.6); // fly away
    const x = BIRD.x + (doorX - BIRD.x) * k1 + k2 * 260;
    const y = BIRD.y - hop + (doorY - BIRD.y) * k1 - k2 * 420;
    return [{ translateX: x }, { translateY: y }, { scale: 1 - k2 * 0.3 }];
  });
  const wing = useDerivedValue(() => {
    const flap = fly.value > 0.35 ? Math.sin(clock.value * 30) * 10 : 2 + Math.sin(clock.value * 2) * 1.5 * amp;
    return `M -4 -2 Q 6 ${-10 - flap} 16 -4 Q 6 0 -4 -2 Z`;
  });
  const sad = useDerivedValue(() => 1 - fly.value);

  return (
    <SceneView scene={scene} gesture={gesture} label="A small bird inside a birdcage that has no door.">
      <Sky top="#20304F" bottom="#5B7DA8" />
      <Circle cx={60} cy={90} r={26} color="#F2E8C9" opacity={0.85} />
      <Path path="M -200 470 L 560 470 L 560 900 L -200 900 Z" color="#2A3A57" />
      {/* hanging hook */}
      <Path path={`M 180 0 L 180 ${CAGE.y - 66}`} color="#8C8C99" style="stroke" strokeWidth={2} />
      <Path path={`M 172 ${CAGE.y - 66} a 8 8 0 1 1 16 0`} color="#C9B27A" style="stroke" strokeWidth={3} />
      {/* bird */}
      <Group transform={birdT}>
        <Shape path={ellipse(0, 0, 18, 14)} color="#F2C14E" />
        <Shape path={ellipse(14, -10, 10, 9)} color="#F2C14E" />
        <Path path={wing} color="#E0A93A" />
        <Path path="M 23 -10 L 31 -8 L 23 -6 Z" color="#E8702A" />
        <Circle cx={16} cy={-12} r={1.6} color="#1A1206" />
        <Group opacity={sad}>
          <Path path="M 12 -16 L 19 -15" color="#1A1206" style="stroke" strokeWidth={1.2} />
        </Group>
        <Path path="M -16 2 L -26 -2 L -24 6 Z" color="#E0A93A" />
      </Group>
      {/* cage: bars minus the cut-out */}
      <Group clip={clipRect} invertClip>
        <Path path={barsPath} color="#C9B27A" style="stroke" strokeWidth={3} strokeCap="round" />
      </Group>
      <Group transform={fallT} opacity={fallO}>
        <Group clip={clipRect}>
          <Path path={barsPath} color="#F2C14E" style="stroke" strokeWidth={3} strokeCap="round" />
        </Group>
      </Group>
      <Path path={`M ${CAGE.x} ${CAGE.y} Q ${CAGE.x} ${CAGE.y - 66} 180 ${CAGE.y - 66} Q ${CAGE.x + CAGE.w} ${CAGE.y - 66} ${CAGE.x + CAGE.w} ${CAGE.y}`} color="#C9B27A" style="stroke" strokeWidth={4} />
      <Path path={`M 180 ${CAGE.y - 66} L 180 ${CAGE.y} M 140 ${CAGE.y - 52} L 140 ${CAGE.y} M 220 ${CAGE.y - 52} L 220 ${CAGE.y}`} color="#C9B27A" style="stroke" strokeWidth={3} />
      <Shape path={`M ${CAGE.x - 8} ${CAGE.y + CAGE.h} L ${CAGE.x + CAGE.w + 8} ${CAGE.y + CAGE.h} L ${CAGE.x + CAGE.w + 2} ${CAGE.y + CAGE.h + 16} L ${CAGE.x - 2} ${CAGE.y + CAGE.h + 16} Z`} color="#8E7A4E" />
      {/* the finger's glowing cut line */}
      <Group opacity={stroke}>
        <Path path={strokePath} color={colors.gold} style="stroke" strokeWidth={6} strokeCap="round" strokeJoin="round" opacity={0.5}>
          <BlurMask blur={6} style="normal" />
        </Path>
        <Path path={strokePath} color="#FFF3CC" style="stroke" strokeWidth={2} strokeCap="round" strokeJoin="round" />
      </Group>
      <Path path={feathers.path} color="#F2C14E" />
    </SceneView>
  );
}

export const level9: LevelDef = {
  id: 9,
  chapter: 1,
  title: { en: 'Caged Bird', hi: 'पिंजरे का पंछी' },
  prompt: { en: 'Free the bird.', hi: 'पंछी को आज़ाद करो।' },
  hints: [
    'If there’s no door… who says you can’t make one?',
    'Your finger can cut. Doors are usually rectangular.',
    'Draw a rectangle with one finger over the cage bars to cut out a door. The bird will fly out. (Touch only.)',
  ],
  answer: 'Draw a rectangle on the bars to cut a door.',
  capabilities: ['draw'],
  wrongLines: [
    'Bars respect rectangles. That was more of a squiggle.',
    'The bird tilts its head. That’s not a door shape.',
    'Close! Doors tend to have four corners.',
    'Tapping the bars just makes a sad little ding.',
  ],
  idle: 'The bird hops in place, wings twitching; moonlight glows behind the cage.',
  flourish: 'The cut bars drop away, the bird hops to the opening and flutters off into the night.',
  Content: CagedBird,
};
