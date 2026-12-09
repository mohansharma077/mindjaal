import { BlurMask, Group, Path } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, dist } from '../../game/geometry';
import { colors, spring, springSoft } from '../../theme';
import { Ground, Shape, Sky } from '../art';

const B = { x: 180, y: 220, rx: 54, ry: 64 };
const ANCHOR = { x: 180, y: 468 };
const POP_AT = 1.85;

function Balloon({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const shreds = useParticles(clock);
  const confetti = useParticles(clock);
  const inflate = useSharedValue(1);
  const start = useSharedValue(1);
  const pinching = useSharedValue(false);
  const sway = useSharedValue(0);
  const bounce = useSharedValue(0);
  const popped = useSharedValue(0);
  const lastSqueak = useSharedValue(1);
  const amp = host.reducedMotion ? 0 : 1;

  const squeak = (level: number) => {
    host.audio.play('pluck', { rate: 1 + level * 0.6, volume: 0.35 });
    host.haptics.lowTick();
  };
  const pop = () => {
    host.audio.play('pop');
    host.haptics.heavy();
    shreds.burst(B.x, B.y, { count: 30, speed: 260, life: 1.1, size: 4, gravity: 420 });
    confetti.burst(B.x, B.y, { count: 40, speed: 200, life: 1.6, size: 2.2, gravity: 160 });
    setTimeout(() => host.onSolved(), 1300);
  };
  const tapWrong = (x: number, y: number) => host.onWrong({ x, y });

  const pinch = Gesture.Pinch()
    .onBegin((e) => {
      if (popped.value) return;
      const p = toScene(scene.frame.value, e.focalX, e.focalY);
      pinching.value = dist(p.x, p.y, B.x, B.y) < B.ry * 2;
      start.value = inflate.value;
    })
    .onUpdate((e) => {
      if (!pinching.value || popped.value) return;
      const v = clamp(start.value * e.scale, 0.85, 2.1);
      inflate.value = v;
      const step = Math.floor(v * 5);
      if (step !== lastSqueak.value && v > 1.1) {
        lastSqueak.value = step;
        scheduleOnRN(squeak, v - 1);
      }
      if (v >= POP_AT) {
        popped.value = 1;
        scheduleOnRN(pop);
      }
    })
    .onFinalize(() => {
      pinching.value = false;
      if (!popped.value) inflate.value = withSpring(1, springSoft);
    });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onUpdate((e) => {
      if (!popped.value) sway.value = clamp(e.translationX / scene.frame.value.s / 300, -0.35, 0.35);
    })
    .onFinalize(() => {
      sway.value = withSpring(0, springSoft);
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (popped.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (dist(p.x, p.y, B.x, B.y) < B.ry * inflate.value) {
      bounce.value = withSequence(withTiming(1, { duration: 90 }), withSpring(0, spring));
      scheduleOnRN(tapWrong, e.x, e.y);
    }
  });

  const gesture = Gesture.Simultaneous(pinch, Gesture.Race(pan, tap));

  // The balloon hangs from its anchor; sway rotates it around the anchor.
  const swingT = useDerivedValue(() => [
    { translateX: ANCHOR.x },
    { translateY: ANCHOR.y },
    { rotate: sway.value + Math.sin(clock.value * 0.8) * 0.04 * amp },
    { translateX: -ANCHOR.x },
    { translateY: -ANCHOR.y },
  ]);
  const balloonT = useDerivedValue(() => {
    const s = inflate.value;
    const b = 1 + bounce.value * 0.06;
    const bob = Math.sin(clock.value * 1.3) * 3 * amp;
    return [{ translateX: B.x }, { translateY: B.y + B.ry + bob }, { scaleX: s * b }, { scaleY: s / b }, { translateX: -B.x }, { translateY: -B.y - B.ry }];
  });
  const visible = useDerivedValue(() => 1 - popped.value);
  // stretched rubber gets paler and shinier
  const strain = useDerivedValue(() => clamp((inflate.value - 1) / (POP_AT - 1), 0, 1) * 0.55);
  const stringPath = useDerivedValue(() => {
    const top = B.y + B.ry + 6 + (inflate.value - 1) * B.ry;
    if (popped.value) return `M ${ANCHOR.x} ${ANCHOR.y} q -10 -30 4 -60 q 10 -20 -4 -30`;
    const w = Math.sin(clock.value * 2) * 6 * amp;
    return `M ${B.x} ${top} Q ${B.x + w} ${(top + ANCHOR.y) / 2} ${ANCHOR.x} ${ANCHOR.y}`;
  });

  return (
    <SceneView scene={scene} gesture={gesture} label="A red balloon tied to a fence post. There is no pin anywhere.">
      <Sky top="#9ED0E6" bottom="#F4E3C6" />
      <Path path="M 40 120 a 18 18 0 0 1 32 -8 a 22 22 0 0 1 40 6 a 14 14 0 0 1 2 26 L 42 144 a 12 12 0 0 1 -2 -24 Z" color="#FFFFFF" opacity={0.8} />
      <Ground y={470} color="#7CA65E" top="#94BE72" />
      {/* fence */}
      {[40, 110, 250, 320].map((x) => (
        <Shape key={x} path={`M ${x - 7} 500 L ${x - 7} 430 L ${x} 420 L ${x + 7} 430 L ${x + 7} 500 Z`} color="#E7D3B0" rimOpacity={0.4} />
      ))}
      <Path path="M 0 446 L 360 446 M 0 476 L 360 476" color="#E7D3B0" style="stroke" strokeWidth={6} />
      <Shape path={`M ${ANCHOR.x - 8} 500 L ${ANCHOR.x - 8} ${ANCHOR.y - 6} L ${ANCHOR.x + 8} ${ANCHOR.y - 6} L ${ANCHOR.x + 8} 500 Z`} color="#C9A97A" />
      <Group transform={swingT}>
        <Path path={stringPath} color="#F4F0E6" style="stroke" strokeWidth={1.4} />
        <Group transform={balloonT} opacity={visible}>
          <Shape path={`M ${B.x} ${B.y + B.ry} C ${B.x - B.rx * 1.35} ${B.y + B.ry * 0.5} ${B.x - B.rx * 1.1} ${B.y - B.ry * 1.1} ${B.x} ${B.y - B.ry} C ${B.x + B.rx * 1.1} ${B.y - B.ry * 1.1} ${B.x + B.rx * 1.35} ${B.y + B.ry * 0.5} ${B.x} ${B.y + B.ry} Z`} color="#E5485F" />
          <Path path={`M ${B.x} ${B.y + B.ry} C ${B.x - B.rx * 1.35} ${B.y + B.ry * 0.5} ${B.x - B.rx * 1.1} ${B.y - B.ry * 1.1} ${B.x} ${B.y - B.ry} C ${B.x + B.rx * 1.1} ${B.y - B.ry * 1.1} ${B.x + B.rx * 1.35} ${B.y + B.ry * 0.5} ${B.x} ${B.y + B.ry} Z`} color="#FFD1D9" opacity={strain} />
          <Path path={`M ${B.x - 30} ${B.y - 30} Q ${B.x - 24} ${B.y - 50} ${B.x - 6} ${B.y - 54}`} color="#FFFFFF" style="stroke" strokeWidth={5} strokeCap="round" opacity={0.6} />
          <Path path={`M ${B.x - 6} ${B.y + B.ry} L ${B.x + 6} ${B.y + B.ry} L ${B.x} ${B.y + B.ry + 8} Z`} color="#C23A4F" />
        </Group>
      </Group>
      <Path path={shreds.path} color="#E5485F" />
      <Path path={confetti.path} color={colors.gold}>
        <BlurMask blur={1} style="solid" />
      </Path>
    </SceneView>
  );
}

export const level5: LevelDef = {
  id: 5,
  chapter: 1,
  title: { en: 'Balloon', hi: 'गुब्बारा' },
  prompt: { en: 'Pop the balloon.', hi: 'गुब्बारा फोड़ो।' },
  hints: [
    'No pin? Balloons have another weakness.',
    'Every balloon has a limit. What if it got bigger… and bigger?',
    'Put two fingers on the balloon and spread them apart to over-inflate it until it pops. (Touch only.)',
  ],
  answer: 'Spread two fingers on the balloon until it bursts.',
  capabilities: ['pinch'],
  wrongLines: [
    'Tickling doesn’t count as popping.',
    'Boop. The balloon is delighted. Still intact.',
    'It bounced. Balloons love that.',
    'You’d need a pin for that. You do not have a pin.',
  ],
  idle: 'The balloon bobs and sways on its string; it stretches pale and shiny as it inflates.',
  flourish: 'A sharp pop: rubber shreds fly, gold confetti flutters down and the string droops.',
  Content: Balloon,
};
