import { Group, Path } from '@shopify/react-native-skia';
import React, { useEffect } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { interpolateColor, useDerivedValue, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { spring } from '../../theme';
import { RIM, roundRect } from '../art';
import { inRect, violet, VioletSky } from './common';

export const GREEN = '#58D26B';
const B = { w: 116, h: 84 };
export const BUTTONS = [
  { x: 52, y: 150 },
  { x: 192, y: 150 },
  { x: 52, y: 290 },
  { x: 192, y: 290 },
];
const LINES = ['Grey. Very, very grey.', 'This one is also grey. They all are.', 'Grey is not a shade of green.', 'Not green. Read the question again.'];

function GreenButton({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const p0 = useSharedValue(0);
  const p1 = useSharedValue(0);
  const p2 = useSharedValue(0);
  const p3 = useSharedValue(0);
  const ps = [p0, p1, p2, p3];
  const g0 = useSharedValue(0);
  const g1 = useSharedValue(0);
  const g2 = useSharedValue(0);
  const g3 = useSharedValue(0);
  const gs = [g0, g1, g2, g3];
  const done = useSharedValue(false);

  useEffect(
    () =>
      host.gameUi.on('promptWord', ({ tinted }) => {
        if (done.get() || host.isSolved()) return;
        if (!tinted) {
          host.whisper('Words can be buttons too. Which one stands out?');
          return true;
        }
        done.set(true);
        gs.forEach((g, i) => g.set(withDelay(i * 140, withTiming(1, { duration: 380 }))));
        host.audio.play('pop', { volume: 0.5 });
        host.haptics.click();
        setTimeout(() => {
          host.audio.play('chime', { volume: 0.5 });
          BUTTONS.forEach((b) => burst.burst(b.x + B.w / 2, b.y + B.h / 2, { count: 10, speed: 90, life: 0.9, size: 2.5 }));
        }, 600);
        setTimeout(() => host.onSolved(), 1700);
        return true;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [host, burst],
  );

  const wrong = (i: number, x: number, y: number) => {
    host.audio.play('tick', { volume: 0.5, rate: 0.7 });
    host.onWrong({ x, y }, LINES[i]);
  };
  const tap = Gesture.Tap()
    .maxDuration(600)
    .onBegin((e) => {
      const p = toScene(scene.frame.value, e.x, e.y);
      for (let i = 0; i < BUTTONS.length; i++) if (inRect(p.x, p.y, { ...BUTTONS[i], ...B })) ps[i].value = withSpring(1, spring);
    })
    .onFinalize(() => {
      for (let i = 0; i < ps.length; i++) ps[i].value = withSpring(0, spring);
    })
    .onEnd((e) => {
      if (done.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      for (let i = 0; i < BUTTONS.length; i++) {
        if (inRect(p.x, p.y, { ...BUTTONS[i], ...B })) {
          scheduleOnRN(wrong, i, e.x, e.y);
          return;
        }
      }
    });

  return (
    <SceneView scene={scene} gesture={tap} label="Four large grey buttons in a grid. None of them is green.">
      <VioletSky />
      <Path path={roundRect(32, 128, 296, 270, 28)} color="#211A45" />
      {BUTTONS.map((b, i) => (
        <PushButton key={i} x={b.x} y={b.y} press={ps[i]} green={gs[i]} />
      ))}
      <Path path={burst.path} color={GREEN} />
    </SceneView>
  );
}

function PushButton({ x, y, press, green }: { x: number; y: number; press: SharedValue<number>; green: SharedValue<number> }) {
  const t = useDerivedValue(() => [{ translateY: press.value * 6 }]);
  const face = useDerivedValue(() => interpolateColor(green.value, [0, 1], [violet.greyHi, GREEN]));
  const side = useDerivedValue(() => interpolateColor(green.value, [0, 1], [violet.grey, '#2E8C40']));
  return (
    <Group>
      <Path path={roundRect(x, y + 10, B.w, B.h, 22)} color={side} />
      <Group transform={t}>
        <Path path={roundRect(x, y, B.w, B.h, 22)} color={face} />
        <Path path={roundRect(x, y, B.w, B.h, 22)} color={RIM} style="stroke" strokeWidth={1.2} opacity={0.25} />
        <Path path={roundRect(x + 12, y + 8, B.w - 24, 14, 7)} color="rgba(255,255,255,0.18)" />
      </Group>
    </Group>
  );
}

export const level15: LevelDef = {
  id: 15,
  chapter: 2,
  title: { en: 'Green Button', hi: 'हरा बटन' },
  prompt: { en: 'Tap the green button.', hi: 'हरे बटन को दबाओ।' },
  promptTint: { word: { en: 'green', hi: 'हरे' }, color: GREEN },
  hints: [
    'There is something green on this screen. It isn’t in the picture.',
    'Read the question. One word in it is a different colour.',
    'Tap the green word “green” in the prompt above the scene. (Touch only.)',
  ],
  answer: 'Tap the word “green” in the prompt.',
  capabilities: ['touch', 'gameUi'],
  wrongLines: LINES,
  idle: 'Four grey buttons wait quietly; they squash down when pressed.',
  flourish: 'All four buttons flood green in a wave and pop with green sparks.',
  Content: GreenButton,
};
