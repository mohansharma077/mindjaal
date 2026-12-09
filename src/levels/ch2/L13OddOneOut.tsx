import { BlurMask, Group, Path, Skia } from '@shopify/react-native-skia';
import React, { useEffect } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { colors } from '../../theme';
import { violet, VioletSky } from './common';

const COLS = 3;
const ROWS = 4;
const R = 28;
export const CIRCLES = Array.from({ length: COLS * ROWS }, (_, i) => ({ x: 90 + (i % COLS) * 90, y: 120 + Math.floor(i / COLS) * 100 }));

/** The badge shows the level number. 13 is odd; the circles are all the same. */
export function isOddLevelNumber(id: number): boolean {
  return id % 2 === 1;
}

function OddOneOut({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const fly = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  useEffect(
    () =>
      host.gameUi.on('press', ({ element }) => {
        if (element !== 'badge' || done.get() || host.isSolved()) return;
        if (!isOddLevelNumber(host.levelId)) return;
        done.set(true);
        fly.set(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.cubic) }));
        host.audio.play('chime', { volume: 0.5, rate: 1.05 });
        host.haptics.click();
        CIRCLES.forEach((c) => burst.burst(c.x, c.y, { count: 6, speed: 50, life: 0.8, size: 2 }));
        setTimeout(() => host.onSolved(), 1700);
        return true;
      }),
    [host, fly, done, burst],
  );

  const wrong = (x: number, y: number) => host.onWrong({ x, y });
  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    for (const c of CIRCLES) {
      if (dist(p.x, p.y, c.x, c.y) < R + 6) {
        scheduleOnRN(wrong, e.x, e.y);
        return;
      }
    }
  });

  // All circles breathe in perfect unison; on solve they stream up toward the badge (top-left).
  const circles = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const breathe = 1 + 0.05 * Math.sin(clock.value * 1.6) * amp;
    const k = fly.value;
    for (let i = 0; i < CIRCLES.length; i++) {
      const c = CIRCLES[i];
      const d = Math.min(1, Math.max(0, k * 1.6 - i * 0.05));
      const x = c.x + (40 - c.x) * d;
      const y = c.y + (-60 - c.y) * d;
      const r = R * breathe * (1 - d * 0.8);
      if (r > 0.5) b.addCircle(x, y, r);
    }
    return b.detach();
  });

  return (
    <SceneView scene={scene} gesture={tap} label="Twelve identical circles in a grid, breathing in unison.">
      <VioletSky />
      <Group opacity={0.4}>
        <Path path={circles} color={violet.glow}>
          <BlurMask blur={10} style="normal" />
        </Path>
      </Group>
      <Path path={circles} color={violet.cardHi} />
      <Path path={circles} color="rgba(242,193,78,0.55)" style="stroke" strokeWidth={1.4} />
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level13: LevelDef = {
  id: 13,
  chapter: 2,
  title: { en: 'Odd One Out', hi: 'अलग कौन' },
  prompt: { en: 'Tap the odd one out.', hi: 'जो अलग है, उस पर टैप करो।' },
  hints: [
    '“Odd” has more than one meaning.',
    'These circles are perfectly identical. Something else on the screen is odd, like a number.',
    'Tap the level badge “13” in the top bar: 13 is an odd number. (Touch only.)',
  ],
  answer: 'Tap the level badge: 13 is odd.',
  capabilities: ['touch', 'gameUi'],
  wrongLines: [
    'They’re all identical. Suspiciously identical.',
    'Same size, same colour, same breathing. Look elsewhere.',
    'That circle is perfectly ordinary.',
    'Even this one is… not odd.',
  ],
  idle: 'Twelve identical circles breathe in perfect unison.',
  flourish: 'The circles stream up toward the level badge like moths to a lamp, scattering sparks.',
  Content: OddOneOut,
};
