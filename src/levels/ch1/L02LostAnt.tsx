import { Circle, Group, Path, Rect, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { DH, DW, SceneView, toScene, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, dist } from '../../game/geometry';
import { colors } from '../../theme';
import { Ground, Shape, Sky, ellipse } from '../art';

const ANT = { x: 243, y: 371 };
const MAX_ZOOM = 12;
const SEE_ZOOM = 3.2; // the ant is only "findable" once you've zoomed in this far

/** Items on the blanket that are not the ant (taps here are wrong). */
const ITEMS = [
  { x: 110, y: 300, r: 40, name: 'sandwich' },
  { x: 270, y: 280, r: 30, name: 'apple' },
  { x: 150, y: 430, r: 32, name: 'cup' },
];

function LostAnt({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const zoom = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const start = useSharedValue({ z: 1, cx: 0, cy: 0, tx: 0, ty: 0 });
  const found = useSharedValue(0);
  const done = useSharedValue(false);

  const clampT = () => {
    'worklet';
    const z = zoom.value;
    tx.value = clamp(tx.value, DW - DW * z, 0);
    ty.value = clamp(ty.value, DH - DH * z, 0);
  };

  const antPos = (t: number) => {
    'worklet';
    return { x: ANT.x + Math.cos(t * 0.6) * 1.6, y: ANT.y + Math.sin(t * 0.9) * 0.9 };
  };

  const solve = () => {
    host.audio.play('pluck', { rate: 1.6 });
    host.haptics.click();
    setTimeout(() => host.onSolved(), 1400);
  };
  const nearMiss = () => host.whisper('Something tiny moved there…');
  const wrong = (x: number, y: number) => host.onWrong({ x, y });

  const pinch = Gesture.Pinch()
    .onBegin((e) => {
      const f = toScene(scene.frame.value, e.focalX, e.focalY);
      start.value = { z: zoom.value, cx: (f.x - tx.value) / zoom.value, cy: (f.y - ty.value) / zoom.value, tx: tx.value, ty: ty.value };
    })
    .onUpdate((e) => {
      if (done.value) return;
      const f = toScene(scene.frame.value, e.focalX, e.focalY);
      const z = clamp(start.value.z * e.scale, 1, MAX_ZOOM);
      zoom.value = z;
      tx.value = f.x - start.value.cx * z;
      ty.value = f.y - start.value.cy * z;
      clampT();
    });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .minDistance(4)
    .onBegin(() => {
      start.value = { ...start.value, tx: tx.value, ty: ty.value };
    })
    .onUpdate((e) => {
      if (done.value || zoom.value <= 1.01) return;
      const s = scene.frame.value.s;
      tx.value = start.value.tx + e.translationX / s;
      ty.value = start.value.ty + e.translationY / s;
      clampT();
    });

  // Double-tap zooms in where you tap: a one-finger way to explore.
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      if (done.value) return;
      const f = toScene(scene.frame.value, e.x, e.y);
      const cx = (f.x - tx.value) / zoom.value;
      const cy = (f.y - ty.value) / zoom.value;
      const z = zoom.value >= MAX_ZOOM - 0.1 ? 1 : Math.min(MAX_ZOOM, zoom.value * 2.5);
      zoom.value = withTiming(z, { duration: 260 });
      tx.value = withTiming(clamp(f.x - cx * z, DW - DW * z, 0), { duration: 260 });
      ty.value = withTiming(clamp(f.y - cy * z, DH - DH * z, 0), { duration: 260 });
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const f = toScene(scene.frame.value, e.x, e.y);
    const z = zoom.value;
    const c = { x: (f.x - tx.value) / z, y: (f.y - ty.value) / z };
    const a = antPos(clock.value);
    const reach = Math.max(3, 24 / (scene.frame.value.s * z));
    const d = dist(c.x, c.y, a.x, a.y);
    if (z >= SEE_ZOOM && d < reach) {
      done.value = true;
      found.value = withTiming(1, { duration: 500 });
      zoom.value = withTiming(1, { duration: 900, easing: Easing.inOut(Easing.cubic) });
      tx.value = withTiming(0, { duration: 900 });
      ty.value = withTiming(0, { duration: 900 });
      scheduleOnRN(solve);
      return;
    }
    if (d < 34) {
      scheduleOnRN(nearMiss);
      return;
    }
    for (let i = 0; i < ITEMS.length; i++) {
      if (dist(c.x, c.y, ITEMS[i].x, ITEMS[i].y) < ITEMS[i].r) {
        scheduleOnRN(wrong, e.x, e.y);
        return;
      }
    }
  });

  const gesture = Gesture.Simultaneous(pinch, pan, Gesture.Exclusive(doubleTap, tap));

  const content = useDerivedValue(() => [{ translateX: tx.value }, { translateY: ty.value }, { scale: zoom.value }]);

  // The ant: three dots and six hair-thin legs that scuttle.
  const ant = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const a = antPos(clock.value);
    p.addCircle(a.x - 0.9, a.y, 0.55);
    p.addCircle(a.x, a.y, 0.42);
    p.addCircle(a.x + 0.8, a.y, 0.48);
    return p.detach();
  });
  const legs = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const a = antPos(clock.value);
    const w = Math.sin(clock.value * 18) * 0.25;
    for (let i = -1; i <= 1; i++) {
      p.moveTo(a.x + i * 0.4, a.y);
      p.lineTo(a.x + i * 0.4 - 0.3 + w, a.y - 0.7);
      p.moveTo(a.x + i * 0.4, a.y);
      p.lineTo(a.x + i * 0.4 - 0.3 - w, a.y + 0.7);
    }
    return p.detach();
  });
  const ringR = useDerivedValue(() => 4 + found.value * 18);
  const antX = useDerivedValue(() => antPos(clock.value).x);
  const antY = useDerivedValue(() => antPos(clock.value).y);

  // Checked picnic blanket.
  let checks = '';
  for (let gx = 0; gx < 9; gx++) {
    for (let gy = 0; gy < 11; gy++) {
      if ((gx + gy) % 2 === 0) checks += `M ${20 + gx * 36} ${130 + gy * 36} h 36 v 36 h -36 Z `;
    }
  }

  return (
    <SceneView scene={scene} gesture={gesture} label="A picnic blanket with a sandwich, an apple and a cup. Pinch or double-tap to zoom.">
      <Sky top="#8FCB8A" bottom="#5E9E62" />
      <Group transform={content}>
        <Ground y={-400} color="#5E9E62" top="#76B672" />
        <Rect x={20} y={130} width={324} height={396} color="#F4EBDD" />
        <Path path={checks} color="#E7798A" opacity={0.85} />
        <Path path="M 20 130 h 324 v 396 h -324 Z" color={colors.gold} style="stroke" strokeWidth={1.2} opacity={0.4} />
        {/* sandwich */}
        <Shape path="M 70 330 L 150 330 L 110 268 Z" color="#E9C27A" />
        <Path path="M 78 326 L 142 326" color="#7BC36A" style="stroke" strokeWidth={4} />
        {/* apple */}
        <Shape path={ellipse(270, 282, 26, 24)} color="#D9435A" />
        <Path path="M 270 258 Q 274 248 282 246" color="#6B4A2E" style="stroke" strokeWidth={2.5} />
        {/* cup */}
        <Shape path="M 128 410 L 172 410 L 166 456 L 134 456 Z" color="#7FB7E8" />
        <Path path={ellipse(150, 410, 22, 5)} color="#5A8EC0" />
        {/* crumbs (red herrings) */}
        <Circle cx={200} cy={340} r={1.2} color="#C9A26B" />
        <Circle cx={212} cy={398} r={1} color="#C9A26B" />
        <Circle cx={96} cy={470} r={1.1} color="#C9A26B" />
        {/* the ant */}
        <Path path={legs} color="#1B1210" style="stroke" strokeWidth={0.12} />
        <Path path={ant} color="#1B1210" />
        <Circle cx={antX} cy={antY} r={ringR} color={colors.gold} style="stroke" strokeWidth={0.6} opacity={found} />
      </Group>
    </SceneView>
  );
}

export const level2: LevelDef = {
  id: 2,
  chapter: 1,
  title: { en: 'The Lost Ant', hi: 'खोई हुई चींटी' },
  prompt: { en: 'Find the ant.', hi: 'चींटी को ढूँढो।' },
  hints: [
    'Ants are famously small. Smaller than you think.',
    'Look closer. Much closer. The picnic can be zoomed.',
    'Pinch to zoom (or double-tap) near the middle-right of the blanket, below the apple. Tap the tiny ant once you can see it. This level is visual-only.',
  ],
  answer: 'Zoom in and tap the 3px ant.',
  capabilities: ['pinch', 'touch'],
  visualOnly: true,
  wrongLines: [
    'That’s lunch, not an ant.',
    'An ant would never sit that still on a sandwich.',
    'Delicious. Also not an ant.',
    'The ant is offended you mixed it up with fruit.',
  ],
  idle: 'The ant scuttles in a tiny loop, legs flickering; visible only when zoomed in.',
  flourish: 'A gold ring blooms around the ant and the view glides back out to show how tiny it was.',
  Content: LostAnt,
};
