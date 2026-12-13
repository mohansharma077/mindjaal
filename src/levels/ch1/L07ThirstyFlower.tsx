import { BlurMask, Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, hash, toScene, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, dist } from '../../game/geometry';
import { colors, springSoft } from '../../theme';
import { Ground, Shape, Sky, ellipse } from '../art';

const FLOWER = { x: 210, y: 470 };
const SQUEEZE = 0.72;

function ThirstyFlower({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const cx = useSharedValue(86);
  const cy = useSharedValue(128);
  const squish = useSharedValue(1);
  const start = useSharedValue(1);
  const dragging = useSharedValue(false);
  const pinchOn = useSharedValue(false);
  const off = useSharedValue({ x: 0, y: 0 });
  const rainT0 = useSharedValue(-10); // clock time the rain started
  const rainX = useSharedValue(0);
  const bloom = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const onRain = (hit: boolean, x: number, y: number) => {
    host.audio.play('splash', { volume: 0.5, rate: 0.8 });
    host.haptics.lowTick();
    if (hit) {
      setTimeout(() => {
        host.audio.play('ding', { volume: 0.35, rate: 1.2 });
        host.haptics.click();
      }, 900);
      setTimeout(() => host.onSolved(), 2200);
    } else {
      setTimeout(() => host.onWrong({ x, y }, 'Lovely rain. Wrong address.'), 600);
    }
  };
  const tapWrong = (x: number, y: number) => host.onWrong({ x, y });
  const tick = () => host.haptics.tick();

  // Defined before makeRain: a worklet captures the helpers it uses when it's created.
  const fromCloud = () => {
    'worklet';
    const f = scene.frame.value;
    return { x: cx.value * f.s + f.ox, y: (cy.value + 60) * f.s + f.oy };
  };
  const makeRain = () => {
    'worklet';
    if (clock.value - rainT0.value < 2.2 || done.value) return;
    rainT0.value = clock.value;
    rainX.value = cx.value;
    const hit = Math.abs(cx.value - FLOWER.x) < 48 && cy.value < FLOWER.y - 80;
    if (hit) {
      done.value = true;
      bloom.value = withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic) });
    }
    const v = fromCloud();
    scheduleOnRN(onRain, hit, v.x, v.y);
  };

  const pinch = Gesture.Pinch()
    .onBegin((e) => {
      const p = toScene(scene.frame.value, e.focalX, e.focalY);
      pinchOn.value = dist(p.x, p.y, cx.value, cy.value) < 90;
      start.value = squish.value;
    })
    .onUpdate((e) => {
      if (!pinchOn.value || done.value) return;
      squish.value = clamp(start.value * e.scale, 0.55, 1.15);
      if (squish.value <= SQUEEZE) makeRain();
    })
    .onFinalize(() => {
      pinchOn.value = false;
      squish.value = withSpring(1, springSoft);
    });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .minDistance(2)
    .onBegin((e) => {
      const p = toScene(scene.frame.value, e.x, e.y);
      if (!done.value && dist(p.x, p.y, cx.value, cy.value) < 60) {
        dragging.value = true;
        off.value = { x: cx.value - p.x, y: cy.value - p.y };
        scheduleOnRN(tick);
      }
    })
    .onUpdate((e) => {
      if (!dragging.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      cx.value = clamp(p.x + off.value.x, 30, 330);
      cy.value = clamp(p.y + off.value.y, 60, 300);
    })
    .onFinalize(() => {
      dragging.value = false;
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (dist(p.x, p.y, FLOWER.x, FLOWER.y - 60) < 50 || dist(p.x, p.y, 300, 84) < 40) scheduleOnRN(tapWrong, e.x, e.y);
  });

  const gesture = Gesture.Simultaneous(pinch, Gesture.Race(pan, tap));

  // Each squeeze rains for ~2 s, after which the cloud can be squeezed again.
  const rain = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const age = clock.value - rainT0.value;
    if (age < 0 || age > 2.2) return p.detach();
    const top = cy.value + 30;
    for (let i = 0; i < 26; i++) {
      const x = rainX.value - 40 + hash(i * 3.1) * 80;
      const speed = 380 + hash(i) * 120;
      const y = top + ((age * speed + hash(i * 7.7) * 300) % 340);
      if (age > 1.8 && y < top + 40) continue;
      p.moveTo(x, y);
      p.lineTo(x - 2, y + 12);
    }
    return p.detach();
  });

  const cloudT = useDerivedValue(() => {
    const drift = Math.sin(clock.value * 0.5) * 4 * amp;
    const s = squish.value;
    return [{ translateX: cx.value + drift }, { translateY: cy.value }, { scaleX: s }, { scaleY: 1 / Math.sqrt(s) }];
  });
  const cloudShade = useDerivedValue(() => clamp((1 - squish.value) * 2.4, 0, 0.7));

  // Stem bends from wilted (droop) to upright as it blooms.
  const stem = useDerivedValue(() => {
    const b = bloom.value;
    const headX = FLOWER.x + 46 * (1 - b);
    const headY = FLOWER.y - 70 - 40 * b + 30 * (1 - b);
    return `M ${FLOWER.x} ${FLOWER.y - 20} Q ${FLOWER.x + 4} ${FLOWER.y - 80} ${headX} ${headY}`;
  });
  const headT = useDerivedValue(() => {
    const b = bloom.value;
    const sway = Math.sin(clock.value * 1.4) * 0.05 * amp;
    return [
      { translateX: FLOWER.x + 46 * (1 - b) },
      { translateY: FLOWER.y - 70 - 40 * b + 30 * (1 - b) },
      { rotate: 1.4 * (1 - b) + sway },
      { scale: 0.7 + 0.4 * b },
    ];
  });
  const petal = useDerivedValue(() => (bloom.value > 0.2 ? '#FF6B8B' : '#B08A7A'));
  const sunGlow = useDerivedValue(() => 0.45 + 0.1 * Math.sin(clock.value * 1.2));
  const sparkle = useDerivedValue(() => (bloom.value > 0.6 ? (bloom.value - 0.6) * 2.5 : 0));

  return (
    <SceneView scene={scene} gesture={gesture} label="A wilted flower in a pot under a hot sun. A small cloud floats in the sky.">
      <Sky top="#F8C77E" bottom="#FFF0D0" />
      <Circle cx={300} cy={84} r={70} color="#FFD27A" opacity={sunGlow}>
        <BlurMask blur={24} style="normal" />
      </Circle>
      <Circle cx={300} cy={84} r={30} color="#FFC14D" />
      <Ground y={500} color="#C9A16E" top="#D9B585" />
      <Path path={rain} color="#7FC4F0" style="stroke" strokeWidth={2} strokeCap="round" />
      {/* cloud */}
      <Group transform={cloudT}>
        <Path path="M -54 20 a 22 22 0 0 1 10 -40 a 30 30 0 0 1 54 -12 a 24 24 0 0 1 44 18 a 18 18 0 0 1 0 34 Z" color="#FFFFFF" />
        <Path path="M -54 20 a 22 22 0 0 1 10 -40 a 30 30 0 0 1 54 -12 a 24 24 0 0 1 44 18 a 18 18 0 0 1 0 34 Z" color="#7C8AA6" opacity={cloudShade} />
        <Path path="M -54 20 a 22 22 0 0 1 10 -40 a 30 30 0 0 1 54 -12 a 24 24 0 0 1 44 18 a 18 18 0 0 1 0 34 Z" color={colors.gold} style="stroke" strokeWidth={1} opacity={0.4} />
      </Group>
      {/* flower */}
      <Path path={stem} color="#5E8F48" style="stroke" strokeWidth={4} strokeCap="round" />
      <Group transform={headT}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Path key={i} path={ellipse(Math.cos((i * Math.PI) / 3) * 14, Math.sin((i * Math.PI) / 3) * 14, 10, 10)} color={petal} />
        ))}
        <Circle cx={0} cy={0} r={8} color="#F2C14E" />
      </Group>
      <Circle cx={FLOWER.x} cy={FLOWER.y - 115} r={40} color={colors.mint} opacity={sparkle}>
        <BlurMask blur={20} style="normal" />
      </Circle>
      {/* pot */}
      <Shape path={`M ${FLOWER.x - 34} ${FLOWER.y - 22} L ${FLOWER.x + 34} ${FLOWER.y - 22} L ${FLOWER.x + 26} ${FLOWER.y + 30} L ${FLOWER.x - 26} ${FLOWER.y + 30} Z`} color="#C4643F" />
      <Path path={`M ${FLOWER.x - 38} ${FLOWER.y - 30} L ${FLOWER.x + 38} ${FLOWER.y - 30} L ${FLOWER.x + 38} ${FLOWER.y - 18} L ${FLOWER.x - 38} ${FLOWER.y - 18} Z`} color="#D9774F" />
    </SceneView>
  );
}

export const level7: LevelDef = {
  id: 7,
  chapter: 1,
  title: 'Thirsty Flower',
  prompt: 'Water the flower.',
  hints: [
    'No watering can… but the sky holds plenty of water.',
    'Move the cloud. Then give it a good squeeze.',
    'Drag the cloud right above the flower, then pinch it with two fingers to wring out the rain. (Touch only.)',
  ],
  answer: 'Drag the cloud over the flower and pinch it to make rain.',
  capabilities: ['drag', 'pinch'],
  wrongLines: [
    'The flower appreciates the thought. It needs water.',
    'Sunshine is the problem, not the solution.',
    'Tapping a wilted flower is just… sad tapping.',
    'Petals don’t drink through fingertips.',
  ],
  idle: 'The cloud drifts lazily, the sun pulses with heat, the wilted head sways.',
  flourish: 'Rain pours, the stem straightens, the head lifts and petals bloom rose with a mint sparkle.',
  Content: ThirstyFlower,
};
