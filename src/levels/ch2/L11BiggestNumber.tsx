import { Group, Path } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneBox, SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { colors } from '../../theme';
import { roundRect, Shape } from '../art';
import { inRect, SceneText, violet, VioletSky } from './common';

/** The small cards. The real answer is the huge 3 painted behind them. */
export const CARDS = [
  { value: '87', x: 30, y: 420 },
  { value: '245', x: 138, y: 420 },
  { value: '999', x: 246, y: 420 },
] as const;
const CARD = { w: 84, h: 62 };
/** Rough glyph box of the giant 3 (scene units). */
export const BIG_THREE = { x: 96, y: 60, w: 168, h: 330 };

const CARD_LINES: Record<string, string> = {
  '87': 'Eighty-seven is doing its best.',
  '245': 'Respectable. Not the biggest, though.',
  '999': 'So many nines, and still not it.',
};

function BiggestNumber({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const glow = useSharedValue(0);
  const pop = useSharedValue(1);
  const fade = useSharedValue(1);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const bob = (i: number) => {
    'worklet';
    return Math.sin(clock.value * 1.3 + i * 1.7) * 3 * amp;
  };
  const y0 = useDerivedValue(() => CARDS[0].y + bob(0));
  const y1 = useDerivedValue(() => CARDS[1].y + bob(1));
  const y2 = useDerivedValue(() => CARDS[2].y + bob(2));
  const ys = [y0, y1, y2];

  const cardPath = (i: number) => roundRect(CARDS[i].x, CARDS[i].y, CARD.w, CARD.h, 14);
  const cardT0 = useDerivedValue(() => [{ translateY: bob(0) }]);
  const cardT1 = useDerivedValue(() => [{ translateY: bob(1) }]);
  const cardT2 = useDerivedValue(() => [{ translateY: bob(2) }]);
  const cardTs = [cardT0, cardT1, cardT2];

  const wrongCard = (i: number, x: number, y: number) => host.onWrong({ x, y }, CARD_LINES[CARDS[i].value]);
  const solve = () => {
    host.audio.play('chime', { volume: 0.5, rate: 0.85 });
    host.haptics.click();
    burst.burst(180, 220, { count: 40, speed: 160, life: 1.2, size: 3 });
    setTimeout(() => host.onSolved(), 1500);
  };

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    for (let i = 0; i < CARDS.length; i++) {
      if (inRect(p.x, p.y - bob(i), { x: CARDS[i].x, y: CARDS[i].y, ...CARD }, 4)) {
        scheduleOnRN(wrongCard, i, e.x, e.y);
        return;
      }
    }
    if (inRect(p.x, p.y, BIG_THREE, 6)) {
      done.value = true;
      glow.value = withTiming(1, { duration: 500 });
      pop.value = withSequence(withTiming(1.08, { duration: 260, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 400 }));
      fade.value = withTiming(0.25, { duration: 600 });
      scheduleOnRN(solve);
    }
  });

  const dimO = useDerivedValue(() => 1 - glow.value);

  return (
    <SceneView
      scene={scene}
      gesture={tap}
      label="Three number cards: 87, 245 and 999. Behind them, painted huge across the wall, is the number 3."
      overlay={
        <>
          <SceneBox scene={scene} x={BIG_THREE.x - 40} y={BIG_THREE.y - 10} w={BIG_THREE.w + 80} h={BIG_THREE.h + 20} opacity={dimO} scale={pop}>
            <SceneText size={340} color="rgba(168,139,255,0.17)">3</SceneText>
          </SceneBox>
          <SceneBox scene={scene} x={BIG_THREE.x - 40} y={BIG_THREE.y - 10} w={BIG_THREE.w + 80} h={BIG_THREE.h + 20} opacity={glow} scale={pop}>
            <SceneText size={340} color={colors.gold}>3</SceneText>
          </SceneBox>
          {CARDS.map((c, i) => (
            <SceneBox key={c.value} scene={scene} x={c.x} y={ys[i]} w={CARD.w} h={CARD.h} opacity={fade}>
              <SceneText size={26} color={violet.paper}>
                {c.value}
              </SceneText>
            </SceneBox>
          ))}
        </>
      }
    >
      <VioletSky />
      {/* wall texture: faint horizontal threads */}
      <Path
        path="M -40 120 L 400 112 M -40 220 L 400 226 M -40 330 L 400 322"
        color="rgba(237,234,246,0.05)"
        style="stroke"
        strokeWidth={1}
      />
      <Group opacity={fade}>
        {CARDS.map((c, i) => (
          <Group key={c.value} transform={cardTs[i]}>
            <Shape path={cardPath(i)} color={violet.card} rimOpacity={0.35} />
          </Group>
        ))}
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level11: LevelDef = {
  id: 11,
  chapter: 2,
  title: { en: 'Biggest Number', hi: 'सबसे बड़ी संख्या' },
  prompt: { en: 'Tap the biggest number.', hi: 'सबसे बड़ी संख्या पर टैप करो।' },
  hints: [
    '“Biggest” can be measured in more than one way.',
    'Don’t compare values. Compare sizes. Look behind the cards.',
    'Tap the huge 3 painted on the wall behind the cards: it is the biggest number by size. (Touch only.)',
  ],
  answer: 'Tap the giant 3 in the background.',
  capabilities: ['touch'],
  wrongLines: ['Big value, small number.', 'Think bigger. Literally.', 'The cards are not the whole picture.'],
  idle: 'The three cards bob gently; the giant 3 glows faintly on the wall behind them.',
  flourish: 'The 3 flushes gold and swells, the cards fade, and a burst of golden sparks fills the wall.',
  Content: BiggestNumber,
};
