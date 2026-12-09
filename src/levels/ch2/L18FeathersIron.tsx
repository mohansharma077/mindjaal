import { BlurMask, Circle, Group, Path } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneBox, SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { colors } from '../../theme';
import { ellipse, roundRect, Shape } from '../art';
import { SceneText, violet, VioletSky } from './common';

const PIVOT = { x: 180, y: 250 };
const ARM = 110;
const HANG = 90;

/** Equal masses balance: the beam's resting tilt is zero. */
export function restingTilt(leftKg: number, rightKg: number): number {
  return Math.atan2(rightKg - leftKg, leftKg + rightKg) * 0.6;
}

function FeathersIron({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const nudge = useSharedValue(0); // brief tilt when a pan is poked
  const glow = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const tilt = useDerivedValue(() => restingTilt(1, 1) + nudge.value + Math.sin(clock.value * 1.1) * 0.012 * amp);
  const end = (side: -1 | 1) => {
    'worklet';
    const a = tilt.value;
    return { x: PIVOT.x + side * Math.cos(a) * ARM, y: PIVOT.y + side * Math.sin(a) * ARM };
  };

  const wrong = (side: number, x: number, y: number) =>
    host.onWrong({ x, y }, side < 0 ? 'Fluffy, yes. Lighter? No.' : 'Iron feels heavier. It isn’t.');
  const solve = () => {
    host.audio.play('chime', { volume: 0.5 });
    host.haptics.click();
    burst.burst(PIVOT.x, PIVOT.y, { count: 34, speed: 130, life: 1.1 });
    setTimeout(() => host.onSolved(), 1600);
  };

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    // the pivot (and the post under it) means "they're equal"
    if (dist(p.x, p.y, PIVOT.x, PIVOT.y + 14) < 30 || (Math.abs(p.x - PIVOT.x) < 16 && p.y > PIVOT.y && p.y < 440)) {
      done.value = true;
      glow.value = withTiming(1, { duration: 600 });
      nudge.value = withSpring(0);
      scheduleOnRN(solve);
      return;
    }
    for (const side of [-1, 1] as const) {
      const q = end(side);
      if (dist(p.x, p.y, q.x, q.y + HANG - 10) < 56) {
        // poke the pan: the beam dips, then settles back level
        nudge.value = withSequence(withTiming(side * 0.12, { duration: 120 }), withSpring(0, { stiffness: 120, damping: 6 }));
        scheduleOnRN(wrong, side, e.x, e.y);
        return;
      }
    }
  });

  const beamT = useDerivedValue(() => [{ translateX: PIVOT.x }, { translateY: PIVOT.y }, { rotate: tilt.value }, { translateX: -PIVOT.x }, { translateY: -PIVOT.y }]);
  const leftT = useDerivedValue(() => {
    const q = end(-1);
    return [{ translateX: q.x }, { translateY: q.y }];
  });
  const rightT = useDerivedValue(() => {
    const q = end(1);
    return [{ translateX: q.x }, { translateY: q.y }];
  });
  const lx = useDerivedValue(() => end(-1).x - 40);
  const ly = useDerivedValue(() => end(-1).y + HANG + 8);
  const rx = useDerivedValue(() => end(1).x - 40);
  const ry = useDerivedValue(() => end(1).y + HANG + 8);
  const featherFloat = useDerivedValue(() => [{ translateY: Math.sin(clock.value * 1.7) * 2 * amp }]);
  const equalsO = useDerivedValue(() => glow.value);
  const pivotO = useDerivedValue(() => 0.25 + glow.value * 0.6);

  const pan = (
    <>
      <Path path={`M 0 0 L -34 ${HANG} M 0 0 L 34 ${HANG}`} color="rgba(237,234,246,0.5)" style="stroke" strokeWidth={1.4} />
      <Shape path={`M -46 ${HANG} Q 0 ${HANG + 26} 46 ${HANG} Z`} color="#8E7CB8" rimOpacity={0.5} />
    </>
  );

  return (
    <SceneView
      scene={scene}
      gesture={tap}
      label="A balance scale on a post. The left pan holds a big fluffy pile of feathers labelled 1 kg; the right pan holds a small iron block labelled 1 kg. The beam is level."
      overlay={
        <>
          <SceneBox scene={scene} x={lx} y={ly} w={80} h={24}>
            <SceneText size={15} color={violet.paper} weight="body">
              1 kg
            </SceneText>
          </SceneBox>
          <SceneBox scene={scene} x={rx} y={ry} w={80} h={24}>
            <SceneText size={15} color={violet.paper} weight="body">
              1 kg
            </SceneText>
          </SceneBox>
          <SceneBox scene={scene} x={PIVOT.x - 40} y={PIVOT.y - 92} w={80} h={60} opacity={equalsO}>
            <SceneText size={48} color={colors.gold}>
              =
            </SceneText>
          </SceneBox>
        </>
      }
    >
      <VioletSky />
      <Path path={ellipse(180, 460, 150, 26)} color="#211A45" />
      {/* post and base */}
      <Shape path={roundRect(PIVOT.x - 7, PIVOT.y, 14, 200, 4)} color="#6B5A8E" rimOpacity={0.4} />
      <Shape path={roundRect(PIVOT.x - 60, 446, 120, 16, 6)} color="#6B5A8E" rimOpacity={0.4} />
      {/* beam */}
      <Group transform={beamT}>
        <Shape path={roundRect(PIVOT.x - ARM - 6, PIVOT.y - 4, ARM * 2 + 12, 8, 4)} color="#B9A6E8" rimOpacity={0.5} />
      </Group>
      {/* pivot */}
      <Group opacity={pivotO}>
        <Circle cx={PIVOT.x} cy={PIVOT.y} r={22} color={colors.gold}>
          <BlurMask blur={10} style="normal" />
        </Circle>
      </Group>
      <Shape path={`M ${PIVOT.x - 14} ${PIVOT.y + 16} L ${PIVOT.x} ${PIVOT.y - 6} L ${PIVOT.x + 14} ${PIVOT.y + 16} Z`} color={colors.gold} rimOpacity={0} />
      <Circle cx={PIVOT.x} cy={PIVOT.y} r={4} color={violet.ink} />
      {/* left pan: feathers */}
      <Group transform={leftT}>
        {pan}
        <Group transform={featherFloat}>
          {[
            [-30, -4, -0.9],
            [-18, -16, -0.5],
            [-4, -26, -0.15],
            [10, -18, 0.3],
            [24, -10, 0.7],
            [34, -2, 1.0],
            [-10, -6, -0.3],
            [6, -4, 0.2],
          ].map(([x, y, r], i) => (
            <Group key={i} transform={[{ translateX: x }, { translateY: HANG + y }, { rotate: r }]}>
              <Path path="M 0 -30 Q 14 -12 0 18 Q -14 -12 0 -30 Z" color="#F4EFFF" />
              <Path path="M 0 -28 L 0 22" color="#B9A6E8" style="stroke" strokeWidth={1.2} />
            </Group>
          ))}
        </Group>
      </Group>
      {/* right pan: iron */}
      <Group transform={rightT}>
        {pan}
        <Shape path={`M -14 ${HANG - 18} L 14 ${HANG - 18} L 18 ${HANG + 2} L -18 ${HANG + 2} Z`} color="#4E5366" rimOpacity={0.6} />
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level18: LevelDef = {
  id: 18,
  chapter: 2,
  title: { en: 'Feathers or Iron', hi: 'पंख या लोहा' },
  prompt: { en: 'Which is heavier: 1 kg of feathers or 1 kg of iron?', hi: 'कौन भारी है: 1 किलो पंख या 1 किलो लोहा?' },
  hints: [
    'Read the labels, not the shapes.',
    'Neither side is the answer. The scale itself can say “equal”.',
    'Both weigh 1 kg. Tap the balance’s centre pivot to answer “they’re equal”. (Touch only.)',
  ],
  answer: 'Tap the pivot: they weigh the same.',
  capabilities: ['touch'],
  wrongLines: ['Fluffy, yes. Lighter? No.', 'Iron feels heavier. It isn’t.', 'A kilogram is a kilogram.'],
  idle: 'The beam breathes almost imperceptibly around level; the feathers float a little.',
  flourish: 'The pivot glows gold, an “=” rises above the beam, and sparks spray from the balance point.',
  Content: FeathersIron,
};
