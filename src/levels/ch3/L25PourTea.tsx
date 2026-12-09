import { BlurMask, Circle, Group, Path, Rect, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, dist } from '../../game/geometry';
import { colors } from '../../theme';
import { ellipse, roundRect, Shape } from '../art';
import { TealSky, useDeviceEvent } from './common';

export const CUP = { x: 248, top: 400, w: 76, h: 56 };
const KETTLE_HOME = { x: 150, y: 250 };
const FLOOR = 470;
const MAX_DROPS = 140;
/** Tea drops that must land in the cup. */
export const DROPS_TO_FILL = 90;
/** Kettle angle (radians) at which tea starts to pour. */
export const POUR_START = 0.55;

/** Spout tip of a kettle at (x, y) turned by `a` radians (clockwise tips it forward). */
export function spoutTip(x: number, y: number, a: number) {
  'worklet';
  const sx = 58;
  const sy = -26;
  return { x: x + sx * Math.cos(a) - sy * Math.sin(a), y: y + sx * Math.sin(a) + sy * Math.cos(a) };
}

/** Kettle angle wanted for a sideways phone tilt (either direction pours). */
export function angleForTilt(tiltX: number): number {
  'worklet';
  return clamp(Math.abs(tiltX) * 1.5, 0, 1.25);
}

function PourTea({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const kx = useSharedValue(KETTLE_HOME.x);
  const ky = useSharedValue(KETTLE_HOME.y);
  const angle = useSharedValue(0);
  const tiltTarget = useSharedValue(0);
  const manual = useSharedValue(0); // 1 while fingers hold the kettle
  const rotStart = useSharedValue(0);
  const off = useSharedValue({ x: 0, y: 0 });
  const dragging = useSharedValue(false);
  const drops = useSharedValue<{ x: number[]; y: number[]; vx: number[]; vy: number[] }>({ x: [], y: [], vx: [], vy: [] });
  const fill = useSharedValue(0);
  const spilled = useSharedValue(0);
  const warned = useSharedValue(false);
  const emitAcc = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const spill = () => host.onWrong(undefined, 'Steady! That’s the table, not the cup.');
  const solve = () => {
    host.audio.play('chime', { volume: 0.5 });
    host.haptics.click();
    burst.burst(CUP.x, CUP.top - 10, { count: 30, speed: 100, life: 1.2, angle: -Math.PI / 2, spread: 1.6 });
    setTimeout(() => host.onSolved(), 1700);
  };
  const glug = () => host.audio.play('pluck', { volume: 0.25, rate: 0.6 + Math.random() * 0.2 });

  useDeviceEvent(host, 'tilt', (t) => {
    tiltTarget.set(angleForTilt(t.x));
  });

  useFrameCallback((f) => {
    if (host.frozen.value) return;
    const dt = Math.min(50, f.timeSincePreviousFrame ?? 16) / 1000;
    // the phone's tilt steers the kettle unless fingers are holding it
    if (!manual.value && !done.value) angle.value += (tiltTarget.value - angle.value) * Math.min(1, dt * 6);
    const d = drops.value;
    if (!done.value && angle.value > POUR_START) {
      emitAcc.value += dt * (angle.value - POUR_START) * 160;
      const tip = spoutTip(kx.value, ky.value, angle.value);
      while (emitAcc.value >= 1 && d.x.length < MAX_DROPS) {
        emitAcc.value -= 1;
        const sp = 60 + (angle.value - POUR_START) * 90;
        d.x.push(tip.x + (Math.random() - 0.5) * 2);
        d.y.push(tip.y);
        d.vx.push(Math.cos(angle.value) * sp + 30 + (Math.random() - 0.5) * 8);
        d.vy.push(Math.sin(angle.value) * sp * 0.5);
      }
      if (emitAcc.value >= 1) emitAcc.value = 0;
    }
    let caught = 0;
    let lost = 0;
    for (let i = d.x.length - 1; i >= 0; i--) {
      const py = d.y[i];
      d.vy[i] += 900 * dt;
      d.x[i] += d.vx[i] * dt;
      d.y[i] += d.vy[i] * dt;
      const surface = CUP.top + CUP.h - fill.value * (CUP.h - 8);
      const inCup = Math.abs(d.x[i] - CUP.x) < CUP.w / 2 - 4;
      if (inCup && py < surface && d.y[i] >= surface) caught++;
      else if (inCup && py < CUP.top && d.y[i] >= CUP.top && Math.abs(d.x[i] - CUP.x) > CUP.w / 2 - 8) lost++;
      else if (d.y[i] > FLOOR) lost++;
      else continue;
      d.x.splice(i, 1);
      d.y.splice(i, 1);
      d.vx.splice(i, 1);
      d.vy.splice(i, 1);
    }
    drops.value = { ...d };
    if (caught && !done.value) {
      fill.value = Math.min(1, fill.value + caught / DROPS_TO_FILL);
      if (Math.random() < 0.15) scheduleOnRN(glug);
      if (fill.value >= 1) {
        done.value = true;
        angle.value = withSpring(0);
        scheduleOnRN(solve);
      }
    }
    if (lost) {
      spilled.value += lost;
      if (spilled.value > 35 && !warned.value) {
        warned.value = true;
        scheduleOnRN(spill);
      }
    }
  });

  // touch only: one finger moves the kettle, two fingers turn it
  const move = Gesture.Pan()
    .onBegin((e) => {
      const p = toScene(scene.frame.value, e.x, e.y);
      dragging.value = !done.value && dist(p.x, p.y, kx.value, ky.value) < 70;
      off.value = { x: kx.value - p.x, y: ky.value - p.y };
    })
    .onUpdate((e) => {
      if (!dragging.value || e.numberOfPointers > 1) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      kx.set(clamp(p.x + off.value.x, 60, 300));
      ky.set(clamp(p.y + off.value.y, 120, 330));
    })
    .onFinalize(() => {
      dragging.value = false;
    });
  const turn = Gesture.Rotation()
    .onStart(() => {
      manual.set(1);
      rotStart.value = angle.value;
    })
    .onUpdate((e) => {
      if (done.value) return;
      angle.set(clamp(rotStart.value + e.rotation, -0.3, 1.4));
    })
    .onFinalize(() => {
      manual.set(0);
      // let go: the kettle settles back to whatever the phone's tilt says
    });
  const gesture = Gesture.Simultaneous(move, turn);

  const kettleT = useDerivedValue(() => [{ translateX: kx.value }, { translateY: ky.value }, { rotate: angle.value }]);
  const dropPath = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const d = drops.value;
    for (let i = 0; i < d.x.length; i++) {
      // the cup's side is opaque: a drop already inside it is hidden until it reaches the tea
      if (d.y[i] > CUP.top + 2 && Math.abs(d.x[i] - CUP.x) < CUP.w / 2 - 4) continue;
      b.addCircle(d.x[i], d.y[i], 3.2);
    }
    return b.detach();
  });
  const teaPath = useDerivedValue(() => {
    const h = fill.value * (CUP.h - 8);
    const top = CUP.top + CUP.h - h;
    const w = CUP.w / 2 - 4;
    const wob = Math.sin(clock.value * 3) * 1.5 * amp * Math.min(1, fill.value * 4);
    return `M ${CUP.x - w} ${top + wob} Q ${CUP.x} ${top - wob} ${CUP.x + w} ${top + wob} L ${CUP.x + w - 4} ${CUP.top + CUP.h - 4} L ${CUP.x - w + 4} ${CUP.top + CUP.h - 4} Z`;
  });
  const steamO = useDerivedValue(() => fill.value * 0.6);
  const steamPath = useDerivedValue(() => {
    const t = clock.value;
    let s = '';
    for (let k = 0; k < 3; k++) {
      const x = CUP.x - 16 + k * 16;
      const ph = t * 1.4 + k;
      s += `M ${x} ${CUP.top - 6} Q ${x + Math.sin(ph) * 8} ${CUP.top - 26} ${x} ${CUP.top - 44} Q ${x - Math.sin(ph) * 8} ${CUP.top - 60} ${x} ${CUP.top - 76} `;
    }
    return s;
  });
  const lineO = useDerivedValue(() => 0.5 + 0.3 * Math.sin(clock.value * 2));

  return (
    <SceneView
      scene={scene}
      gesture={gesture}
      label="A copper kettle sits on the left of a kitchen counter, and an empty teacup on a saucer waits on the right. A faint line inside the cup marks where full is."
    >
      <TealSky />
      <Rect x={-400} y={456} width={1200} height={400} color="#3B2E2A" />
      <Rect x={-400} y={456} width={1200} height={6} color="#5A463F" />
      {/* tiles */}
      {Array.from({ length: 8 }, (_, i) => (
        <Path key={i} path={`M ${i * 50 - 20} 0 L ${i * 50 - 20} 456`} color="rgba(78,216,224,0.05)" style="stroke" strokeWidth={1} />
      ))}
      {/* cup and saucer */}
      <Path path={ellipse(CUP.x, CUP.top + CUP.h + 4, 56, 9)} color="#D9E8EA" />
      <Shape path={`M ${CUP.x - CUP.w / 2} ${CUP.top} L ${CUP.x + CUP.w / 2} ${CUP.top} L ${CUP.x + CUP.w / 2 - 8} ${CUP.top + CUP.h} L ${CUP.x - CUP.w / 2 + 8} ${CUP.top + CUP.h} Z`} color="#F1F7F8" rimOpacity={0.5} />
      <Path path={`M ${CUP.x + CUP.w / 2 - 2} ${CUP.top + 12} Q ${CUP.x + CUP.w / 2 + 22} ${CUP.top + 16} ${CUP.x + CUP.w / 2 - 6} ${CUP.top + 38}`} color="#F1F7F8" style="stroke" strokeWidth={6} />
      <Path path={teaPath} color="#B5651D" />
      <Path path={`M ${CUP.x - CUP.w / 2 + 6} ${CUP.top + 8} L ${CUP.x + CUP.w / 2 - 6} ${CUP.top + 8}`} color={colors.gold} style="stroke" strokeWidth={1} opacity={lineO} />
      <Group opacity={steamO}>
        <Path path={steamPath} color="rgba(255,255,255,0.6)" style="stroke" strokeWidth={2.5} strokeCap="round">
          <BlurMask blur={2} style="normal" />
        </Path>
      </Group>
      {/* tea stream */}
      <Path path={dropPath} color="#C27428" />
      {/* kettle (local: body centred at 0,0, spout to the right) */}
      <Group transform={kettleT}>
        <Path path="M 26 -6 Q 48 -10 58 -28 L 62 -24 Q 52 0 30 10 Z" color="#B4693A" />
        <Shape path="M -40 22 Q -46 -20 -20 -34 L 20 -34 Q 46 -20 40 22 Q 0 34 -40 22 Z" color="#C97B45" rimOpacity={0.6} />
        <Path path="M -30 -32 Q 0 -70 30 -32" color="#7A4424" style="stroke" strokeWidth={6} strokeCap="round" />
        <Shape path={roundRect(-14, -42, 28, 10, 4)} color="#8C5130" rimOpacity={0.5} />
        <Circle cx={0} cy={-46} r={5} color="#8C5130" />
        <Path path="M -30 -10 Q -26 -24 -12 -28" color="rgba(255,255,255,0.35)" style="stroke" strokeWidth={4} strokeCap="round" />
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level25: LevelDef = {
  id: 25,
  chapter: 3,
  title: { en: 'Pour the Tea', hi: 'चाय डालो' },
  prompt: { en: 'Fill the cup.', hi: 'कप भरो।' },
  hints: [
    'Kettles pour when you tip them. What could tip this one?',
    'The kettle leans the way your phone leans.',
    'Tilt your phone sideways so the kettle pours, and hold it until the cup is full. Touch only: drag the kettle over the cup with one finger, then twist it with two fingers to pour.',
  ],
  answer: 'Tilt the phone to pour (or drag the kettle and two-finger rotate it).',
  capabilities: ['accelerometer', 'drag', 'multitouch'],
  wrongLines: ['Steady! That’s the table, not the cup.', 'The kettle won’t pour itself.', 'Tea waits for no one. Except you, apparently.'],
  idle: 'The kettle sits still while the gold “full” line in the cup glimmers.',
  flourish: 'Tea pours in an arc and fills the cup with a gentle wobble, steam curls up and gold sparkles rise.',
  Content: PourTea,
};
