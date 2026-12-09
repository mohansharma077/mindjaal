import { BlurMask, Group, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneBox, SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { colors } from '../../theme';
import { ellipse, Shape } from '../art';
import { SceneText, violet, VioletSky } from './common';

/** Stars drawn in the scene. The level badge carries one more (Chapter 2's mark). */
export const SCENE_STARS: [number, number, number][] = [
  [62, 92, 16], [168, 60, 12], [292, 104, 18], [112, 196, 11], [238, 210, 14], [58, 300, 13], [312, 290, 12],
];
export const STAR_ANSWER = SCENE_STARS.length + 1;
export const CHOICES = [6, 7, 8, 9];
const CHOICE_Y = 470;
const choiceX = (i: number) => 60 + i * 80;

export function starPath(cx: number, cy: number, r: number): string {
  let d = '';
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 === 0 ? r : r * 0.45;
    d += `${k === 0 ? 'M' : 'L'} ${cx + Math.cos(a) * rr} ${cy + Math.sin(a) * rr} `;
  }
  return d + 'Z';
}
const ALL_STARS = SCENE_STARS.map(([x, y, r]) => starPath(x, y, r)).join(' ');

function CountStars({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const picked = useSharedValue(-1);
  const done = useSharedValue(0);
  const amp = host.reducedMotion ? 0 : 1;

  const wrong = (i: number, x: number, y: number) => {
    const n = CHOICES[i];
    const line =
      n === SCENE_STARS.length
        ? 'You counted the sky. Count everything on the screen.'
        : n < SCENE_STARS.length
          ? 'A few slipped past you. Count again, slowly.'
          : 'Generous! But that’s too many.';
    host.onWrong({ x, y }, line);
  };
  const solve = (i: number) => {
    host.audio.play('chime', { volume: 0.5 });
    host.haptics.click();
    burst.burst(choiceX(i), CHOICE_Y, { count: 30, speed: 130, life: 1 });
    SCENE_STARS.forEach(([x, y]) => burst.burst(x, y, { count: 8, speed: 60, life: 0.9, size: 2 }));
    setTimeout(() => host.onSolved(), 1600);
  };
  const tapStar = () => {
    host.audio.play('pluck', { volume: 0.4, rate: 1.4 });
    host.haptics.tick();
  };

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    for (let i = 0; i < CHOICES.length; i++) {
      if (dist(p.x, p.y, choiceX(i), CHOICE_Y) < 32) {
        picked.value = i;
        if (CHOICES[i] === STAR_ANSWER) {
          done.value = withTiming(1, { duration: 900 });
          scheduleOnRN(solve, i);
        } else scheduleOnRN(wrong, i, e.x, e.y);
        return;
      }
    }
    for (const [x, y, r] of SCENE_STARS) if (dist(p.x, p.y, x, y) < r + 10) scheduleOnRN(tapStar);
  });

  const twinkle = useDerivedValue(() => 0.75 + 0.25 * Math.sin(clock.value * 2.2) * amp);
  const constellation = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const k = done.value;
    if (k <= 0) return b.detach();
    const n = Math.max(1, Math.floor(k * SCENE_STARS.length));
    for (let i = 0; i < n; i++) {
      if (i === 0) b.moveTo(SCENE_STARS[i][0], SCENE_STARS[i][1]);
      else b.lineTo(SCENE_STARS[i][0], SCENE_STARS[i][1]);
    }
    return b.detach();
  });
  const choiceRing = (i: number) => ellipse(choiceX(i), CHOICE_Y, 30, 30);

  return (
    <SceneView
      scene={scene}
      gesture={tap}
      label={`A night sky with stars above a hill and a crescent moon. Four answer buttons: ${CHOICES.join(', ')}.`}
      overlay={CHOICES.map((n, i) => (
        <SceneBox key={n} scene={scene} x={choiceX(i) - 30} y={CHOICE_Y - 30} w={60} h={60}>
          <SceneText size={26} color={violet.paper}>
            {n}
          </SceneText>
        </SceneBox>
      ))}
    >
      <VioletSky />
      {/* moon: a crescent, not a star */}
      <Path path="M 214 330 a 34 34 0 1 0 40 -50 a 28 28 0 1 1 -40 50 Z" color="#F4EBD0" opacity={0.85} />
      <Group opacity={twinkle}>
        <Path path={ALL_STARS} color={colors.gold} opacity={0.45}>
          <BlurMask blur={8} style="normal" />
        </Path>
      </Group>
      <Path path={ALL_STARS} color="#FFE7A3" />
      <Path path={constellation} color={colors.gold} style="stroke" strokeWidth={1.5} opacity={0.8} />
      <Shape path="M -200 420 Q 100 370 220 400 T 560 390 L 560 900 L -200 900 Z" color="#211A45" rimOpacity={0.3} />
      {CHOICES.map((n, i) => (
        <Shape key={n} path={choiceRing(i)} color={violet.card} rimOpacity={0.4} />
      ))}
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level12: LevelDef = {
  id: 12,
  chapter: 2,
  title: { en: 'Count the Stars', hi: 'तारे गिनो' },
  prompt: { en: 'How many stars are there?', hi: 'कितने तारे हैं?' },
  hints: [
    'The question doesn’t say “in the sky”.',
    'Look at the whole screen, including the bar at the very top.',
    `There are ${SCENE_STARS.length} stars in the sky and one more beside the level number in the top bar. Tap ${STAR_ANSWER}. (Touch only.)`,
  ],
  answer: `${STAR_ANSWER}: the sky's stars plus the star in the level badge.`,
  capabilities: ['touch', 'gameUi'],
  wrongLines: ['Count again, slowly.', 'Not quite. Every star counts.', 'Close, but the screen is bigger than the sky.'],
  idle: 'Stars twinkle softly above a violet hill; the crescent moon glows.',
  flourish: 'The stars link into a golden constellation and burst into sparks.',
  Content: CountStars,
};
