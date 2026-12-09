import { Group, Path } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneBox, SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { colors, spring } from '../../theme';
import { roundRect, Shape } from '../art';
import { inRect, SceneText, violet, VioletSky } from './common';

export const WORD = 'SEVEN';
const T = { w: 56, h: 72, gap: 4, y: 236 };
const slotX = (i: number, n = WORD.length) => {
  'worklet';
  return (360 - (n * T.w + (n - 1) * T.gap)) / 2 + i * (T.w + T.gap);
};

/** The word left after removing letter `i`. */
export function without(word: string, i: number): string {
  return word.slice(0, i) + word.slice(i + 1);
}

function MakeSevenEven({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const x0 = useSharedValue(slotX(0));
  const x1 = useSharedValue(slotX(1));
  const x2 = useSharedValue(slotX(2));
  const x3 = useSharedValue(slotX(3));
  const x4 = useSharedValue(slotX(4));
  const y0 = useSharedValue(T.y);
  const y1 = useSharedValue(T.y);
  const y2 = useSharedValue(T.y);
  const y3 = useSharedValue(T.y);
  const y4 = useSharedValue(T.y);
  const xs = [x0, x1, x2, x3, x4];
  const ys = [y0, y1, y2, y3, y4];
  const drag = useSharedValue(-1);
  const off = useSharedValue({ x: 0, y: 0 });
  const sGone = useSharedValue(0);
  const glow = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const lift = () => {
    host.audio.play('pluck', { volume: 0.4, rate: 1.2 });
    host.haptics.tick();
  };
  const wrong = (x: number, y: number, msg?: string) => host.onWrong({ x, y }, msg);
  const solve = () => {
    host.audio.play('whoosh', { volume: 0.4 });
    setTimeout(() => {
      host.audio.play('chime', { volume: 0.5 });
      host.haptics.click();
      burst.burst(180, T.y + T.h / 2, { count: 36, speed: 140, life: 1.1 });
    }, 450);
    setTimeout(() => host.onSolved(), 1800);
  };

  const pan = Gesture.Pan()
    .minDistance(4)
    .onBegin((e) => {
      if (done.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      for (let i = WORD.length - 1; i >= 0; i--) {
        if (inRect(p.x, p.y, { x: xs[i].value, y: ys[i].value, w: T.w, h: T.h }, 4)) {
          drag.value = i;
          off.value = { x: xs[i].value - p.x, y: ys[i].value - p.y };
          scheduleOnRN(lift);
          return;
        }
      }
    })
    .onUpdate((e) => {
      const i = drag.value;
      if (i < 0) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      xs[i].value = p.x + off.value.x;
      ys[i].value = p.y + off.value.y;
    })
    .onEnd((e) => {
      const i = drag.value;
      if (i < 0) return;
      const moved = dist(xs[i].value, ys[i].value, slotX(i), T.y);
      if (i === 0 && moved > 80) {
        done.value = true;
        sGone.value = withTiming(1, { duration: 500 });
        ys[0].value = withTiming(ys[0].value + 260, { duration: 600 });
        for (let k = 1; k < WORD.length; k++) xs[k].value = withDelay(120, withSpring(slotX(k - 1, WORD.length - 1), spring));
        glow.value = withDelay(450, withTiming(1, { duration: 500 }));
        scheduleOnRN(solve);
      } else {
        xs[i].value = withSpring(slotX(i), spring);
        ys[i].value = withSpring(T.y, spring);
        if (i !== 0 && moved > 60) scheduleOnRN(wrong, e.x, e.y, `Without that ${WORD[i]}, it’s just gibberish.`);
      }
    })
    .onFinalize(() => {
      drag.value = -1;
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (dist(p.x, p.y, 180, 130) < 50) scheduleOnRN(wrong, e.x, e.y, 'A digit can’t be split. A word can.');
  });

  const gesture = Gesture.Race(pan, tap);
  const sevenO = useDerivedValue(() => 0.5 * (1 - glow.value) + 0.04 * Math.sin(clock.value * 1.5) * amp);

  return (
    <SceneView
      scene={scene}
      gesture={gesture}
      label="The word SEVEN spelled in five letter tiles, with a small 7 above it. Each tile can be dragged."
      overlay={
        <>
          <SceneBox scene={scene} x={140} y={88} w={80} h={84} opacity={sevenO}>
            <SceneText size={72} color={violet.glow}>
              7
            </SceneText>
          </SceneBox>
          {WORD.split('').map((ch, i) => (
            <SceneBox key={i} scene={scene} x={xs[i]} y={ys[i]} w={T.w} h={T.h}>
              <SceneText size={40} color={violet.ink}>
                {ch}
              </SceneText>
            </SceneBox>
          ))}
        </>
      }
    >
      <VioletSky />
      <Path path={roundRect(20, T.y + T.h + 12, 320, 10, 5)} color="#211A45" />
      {WORD.split('').map((_, i) => (
        <Tile key={i} x={xs[i]} y={ys[i]} glow={i === 0 ? undefined : glow} />
      ))}
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

function Tile({ x, y, glow }: { x: SharedValue<number>; y: SharedValue<number>; glow?: SharedValue<number> }) {
  const t = useDerivedValue(() => [{ translateX: x.value }, { translateY: y.value }]);
  const go = useDerivedValue(() => (glow ? glow.value : 0));
  return (
    <Group transform={t}>
      <Path path={roundRect(2, 6, T.w, T.h, 10)} color="rgba(0,0,0,0.3)" />
      <Shape path={roundRect(0, 0, T.w, T.h, 10)} color="#EDE6FF" rimOpacity={0.6} />
      <Path path={roundRect(0, 0, T.w, T.h, 10)} color={colors.gold} opacity={go} style="stroke" strokeWidth={3} />
    </Group>
  );
}

export const level19: LevelDef = {
  id: 19,
  chapter: 2,
  title: { en: 'Make Seven Even', hi: 'सात को सम बनाओ' },
  prompt: { en: 'Make seven an even number.', hi: 'सात को सम संख्या बनाओ।' },
  hints: [
    'You can’t change the number. Can you change the word?',
    'The letter tiles move. One of them is in the way of an even.',
    'Drag the S off the word SEVEN; what’s left reads EVEN. (Touch only. The word is in English letters.)',
  ],
  answer: 'Drag the S away from SEVEN to leave EVEN.',
  capabilities: ['drag'],
  wrongLines: ['That letter is load-bearing.', 'Without that letter, it’s just gibberish.', 'Seven stays odd until you edit it.'],
  idle: 'The small 7 above the tiles pulses faintly.',
  flourish: 'The S drops away, E-V-E-N slide together and glow gold, and the odd little 7 above fades away.',
  Content: MakeSevenEven,
};
