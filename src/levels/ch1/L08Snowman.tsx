import { BlurMask, Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withDelay, withSequence, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, hash, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, dist } from '../../game/geometry';
import { colors, spring } from '../../theme';
import { Ground, Shape, Sky, ellipse } from '../art';

const GROUND = 450;
const STACK_X = 170;
const RADII = [46, 34, 24]; // big, medium, small
const HOME = [
  { x: 64, y: 470 },
  { x: 290, y: 480 },
  { x: 220, y: 500 },
];
/** Where each ball sits once stacked (slightly sunk into the one below). */
const STACK_Y = [GROUND - 46 + 6, GROUND - 46 + 6 - 46 - 34 + 10, GROUND - 46 + 6 - 46 - 34 + 10 - 34 - 24 + 8];
const RABBIT = { x: 312, y: 412 };

/** A ball may join the stack only in order: biggest first, smallest last. */
export function canStack(stackSize: number, ball: number): boolean {
  'worklet';
  return ball === stackSize;
}

function Snowman({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const sparkle = useParticles(clock);
  const bx = [useSharedValue(HOME[0].x), useSharedValue(HOME[1].x), useSharedValue(HOME[2].x)];
  const by = [useSharedValue(HOME[0].y), useSharedValue(HOME[1].y), useSharedValue(HOME[2].y)];
  const stack = useSharedValue(0);
  const drag = useSharedValue(-1);
  const off = useSharedValue({ x: 0, y: 0 });
  const rabbitHop = useSharedValue(0);
  const nose = useSharedValue(0);
  const faceO = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const onStack = (n: number) => {
    host.audio.play('thud', { volume: 0.5, rate: 1.3 });
    host.haptics.click();
    if (n === 3) setTimeout(() => host.whisper('Something’s missing… right in the middle of its face.'), 500);
  };
  const onBadOrder = (x: number, y: number, ball: number) => {
    const msg =
      ball === 2
        ? 'A snowman on a tiny bottom? Bold. Wobbly, but bold.'
        : 'It wobbles… and rolls right off. Think about what goes at the bottom.';
    host.onWrong({ x, y }, msg);
  };
  const onRabbitEarly = (x: number, y: number) => host.onWrong({ x, y });
  const onGift = () => {
    host.audio.play('pluck', { rate: 1.4 });
    setTimeout(() => {
      host.audio.play('chime', { volume: 0.4, rate: 1.1 });
      host.haptics.click();
      sparkle.burst(STACK_X, STACK_Y[2], { count: 36, speed: 120, life: 1.2, size: 2.2 });
    }, 900);
    setTimeout(() => host.onSolved(), 2100);
  };
  const tick = () => host.haptics.tick();

  const ballAt = (x: number, y: number) => {
    'worklet';
    // topmost (smallest) first; stacked balls are locked
    for (let i = 2; i >= 0; i--) {
      const stacked = i < stack.value;
      if (!stacked && dist(x, y, bx[i].value, by[i].value) < RADII[i] + 12) return i;
    }
    return -1;
  };

  const pan = Gesture.Pan()
    .minDistance(2)
    .onBegin((e) => {
      if (done.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      const i = ballAt(p.x, p.y);
      if (i >= 0) {
        drag.value = i;
        off.value = { x: bx[i].value - p.x, y: by[i].value - p.y };
        scheduleOnRN(tick);
      }
    })
    .onUpdate((e) => {
      const i = drag.value;
      if (i < 0) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      bx[i].value = clamp(p.x + off.value.x, 20, 340);
      by[i].value = clamp(p.y + off.value.y, 120, 520);
    })
    .onFinalize((e) => {
      const i = drag.value;
      if (i < 0) return;
      drag.value = -1;
      const n = stack.value;
      const near = Math.abs(bx[i].value - STACK_X) < 62 && by[i].value < GROUND + 40;
      if (near && canStack(n, i)) {
        bx[i].value = withSpring(STACK_X, spring);
        by[i].value = withSpring(STACK_Y[n], spring);
        stack.value = n + 1;
        if (n + 1 === 3) faceO.value = withDelay(250, withTiming(1, { duration: 500 }));
        scheduleOnRN(onStack, n + 1);
        return;
      }
      if (near) {
        // wrong order: wobble on top, then roll home
        bx[i].value = withSequence(withTiming(STACK_X + 8, { duration: 90 }), withTiming(STACK_X - 8, { duration: 90 }), withSpring(HOME[i].x, spring));
        by[i].value = withSpring(HOME[i].y, spring);
        scheduleOnRN(onBadOrder, e.x, e.y, i);
        return;
      }
      by[i].value = withSpring(Math.max(by[i].value, GROUND + 10), spring);
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (dist(p.x, p.y, RABBIT.x, RABBIT.y) < 40) {
      if (stack.value < 3) {
        scheduleOnRN(onRabbitEarly, e.x, e.y);
        return;
      }
      done.value = true;
      rabbitHop.value = withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) });
      nose.value = withDelay(850, withSpring(1, spring));
      scheduleOnRN(onGift);
    }
  });

  const gesture = Gesture.Race(pan, tap);

  const headX = bx[2];
  const headY = by[2];
  const face = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const x = headX.value;
    const y = headY.value;
    p.addCircle(x - 8, y - 6, 2.6);
    p.addCircle(x + 8, y - 6, 2.6);
    for (let k = 0; k < 5; k++) p.addCircle(x - 9 + k * 4.5, y + 9 + Math.sin((k / 4) * Math.PI) * 3, 1.5);
    return p.detach();
  });
  const noseT = useDerivedValue(() => [{ translateX: headX.value }, { translateY: headY.value + 1 }, { scale: nose.value }]);
  // Rabbit hops in arcs toward the snowman, then back.
  const rabbitT = useDerivedValue(() => {
    const h = rabbitHop.value;
    const x = RABBIT.x + (STACK_X + 70 - RABBIT.x) * Math.min(1, h * 1.6);
    const hop = Math.abs(Math.sin(h * Math.PI * 3)) * 22;
    const breathe = 1 + Math.sin(clock.value * 2) * 0.02 * amp;
    return [{ translateX: x }, { translateY: RABBIT.y - hop }, { scaleY: breathe }];
  });
  const carrotHeld = useDerivedValue(() => (nose.value > 0.01 ? 0 : 1));
  const ear = useDerivedValue(() => Math.max(0, Math.sin(clock.value * 3.1)) ** 8 * 0.3 * amp);
  const earT = useDerivedValue(() => [{ rotate: ear.value }]);
  const flakes = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const t = clock.value;
    for (let i = 0; i < 40; i++) {
      const x = ((hash(i) * 400 + Math.sin(t * 0.7 + i) * 14 * amp) % 380) - 10;
      const y = ((hash(i * 2.3) * 600 + t * (24 + hash(i * 5) * 30) * amp) % 580) - 20;
      p.addCircle(x, y, 0.8 + hash(i * 9) * 1.8);
    }
    return p.detach();
  });

  return (
    <SceneView scene={scene} gesture={gesture} label="Three snowballs of different sizes on the snow, and a rabbit holding a carrot.">
      <Sky top="#2E3A66" bottom="#8FA3CF" />
      <Path path="M -200 420 Q 60 360 200 400 T 560 380 L 560 900 L -200 900 Z" color="#C9D6EE" opacity={0.6} />
      <Ground y={GROUND} color="#E9F0FA" top="#F6F9FF" />
      <Path path={ellipse(STACK_X, GROUND + 4, 56, 7)} color="#B9C8E2" opacity={0.6} />
      {/* snowballs (drawn big → small so smaller ones sit on top) */}
      {[0, 1, 2].map((i) => (
        <Group key={i}>
          <Circle cx={bx[i]} cy={by[i]} r={RADII[i]} color="#FFFFFF" />
          <Circle cx={bx[i]} cy={by[i]} r={RADII[i]} color="#C6D3EC" style="stroke" strokeWidth={3} opacity={0.6} />
          <Circle cx={bx[i]} cy={by[i]} r={RADII[i]} color={colors.gold} style="stroke" strokeWidth={1} opacity={0.4} />
        </Group>
      ))}
      <Group opacity={faceO}>
        <Path path={face} color="#2A2A3A" />
      </Group>
      <Group transform={noseT}>
        <Path path="M 0 -3 L 20 0 L 0 3 Z" color="#F28C28" />
      </Group>
      {/* rabbit */}
      <Group transform={rabbitT}>
        <Shape path={ellipse(0, 10, 20, 18)} color="#D9CFC4" />
        <Shape path={ellipse(-4, -14, 13, 12)} color="#D9CFC4" />
        <Group transform={earT} origin={{ x: -8, y: -22 }}>
          <Path path={ellipse(-10, -36, 4, 13)} color="#D9CFC4" />
          <Path path={ellipse(-10, -36, 2, 9)} color="#F2B8C0" />
        </Group>
        <Path path={ellipse(2, -38, 4, 13)} color="#D9CFC4" />
        <Circle cx={-9} cy={-16} r={1.8} color="#2A1A1A" />
        <Group opacity={carrotHeld}>
          <Path path="M -26 4 L -6 0 L -6 8 Z" color="#F28C28" />
          <Path path="M -6 2 l 6 -5 M -6 4 l 7 -1" color="#5E8F48" style="stroke" strokeWidth={2} />
        </Group>
      </Group>
      <Path path={sparkle.path} color={colors.gold}>
        <BlurMask blur={1} style="solid" />
      </Path>
      <Path path={flakes} color="#FFFFFF" opacity={0.85} />
    </SceneView>
  );
}

export const level8: LevelDef = {
  id: 8,
  chapter: 1,
  title: { en: 'Snowman', hi: 'बर्फ़ का पुतला' },
  prompt: { en: 'Build the snowman.', hi: 'बर्फ़ का पुतला बनाओ।' },
  hints: [
    'Every snowman needs a solid foundation.',
    'Biggest at the bottom, smallest on top. And every face needs a nose: who has a carrot?',
    'Drag the snowballs onto the snow patch from biggest to smallest, then tap the rabbit to hand over its carrot. (Touch only.)',
  ],
  answer: 'Stack big → medium → small, then tap the rabbit for the carrot nose.',
  capabilities: ['drag', 'touch'],
  wrongLines: [
    'The rabbit guards its carrot for a worthy snowman.',
    'Finish the body first. The rabbit has standards.',
    'The rabbit clutches its carrot tighter.',
    'No snowman yet, no carrot yet. Rabbit rules.',
  ],
  idle: 'Snowflakes drift down, the rabbit breathes and twitches an ear.',
  flourish: 'The rabbit hops over, plants the carrot nose and the snowman sparkles in gold.',
  Content: Snowman,
};
