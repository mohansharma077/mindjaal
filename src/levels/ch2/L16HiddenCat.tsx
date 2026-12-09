import { Group, Path } from '@shopify/react-native-skia';
import React, { useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneBox, SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { colors } from '../../theme';
import { ellipse, roundRect, Shape } from '../art';
import { inRect, SceneText, violet, VioletSky } from './common';

const CW = 22; // letter cell
const CH = 30;
/** Signs in the street. Two of them hide a C-A-T. */
export const SIGNS = [
  { word: 'EDUCATION', x: 42, y: 112 },
  { word: 'LOCATION', x: 150, y: 318 },
  { word: 'BAKERY', x: 224, y: 204 },
] as const;

/** If the selected letters of `word` spell C-A-T in a row, returns true. */
export function spellsCat(word: string, selected: number[]): boolean {
  if (selected.length !== 3) return false;
  const s = [...selected].sort((a, b) => a - b);
  return s[1] === s[0] + 1 && s[2] === s[1] + 1 && word.slice(s[0], s[0] + 3) === 'CAT';
}

const BUSH = { x: 240, y: 430, w: 90, h: 50 };
const BOX = { x: 40, y: 430, w: 70, h: 54 };

function HiddenCat({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const [sel, setSel] = useState<{ sign: number; idx: number[] }>({ sign: -1, idx: [] });
  const [solved, setSolved] = useState(false);
  const cat = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const tapLetter = (sign: number, i: number, x: number, y: number) => {
    if (solved) return;
    const word = SIGNS[sign].word;
    const ch = word[i];
    host.audio.play('tick', { volume: 0.5, rate: 1.2 });
    host.haptics.tick();
    if (!'CAT'.includes(ch)) {
      setSel({ sign: -1, idx: [] });
      host.onWrong({ x, y }, `“${ch}” has nothing feline about it.`);
      return;
    }
    const same = sel.sign === sign ? sel.idx : [];
    if (same.includes(i)) {
      setSel({ sign, idx: same.filter((k) => k !== i) });
      return;
    }
    const idx = [...same, i];
    if (idx.length === 3) {
      if (spellsCat(word, idx)) {
        setSel({ sign, idx });
        setSolved(true);
        done.set(true);
        cat.set(withTiming(1, { duration: 900, easing: Easing.out(Easing.back(1.6)) }));
        host.audio.play('pop', { volume: 0.6, rate: 1.6 });
        host.haptics.click();
        const cx = SIGNS[sign].x + (idx[1] + 0.5) * CW;
        burst.burst(cx, SIGNS[sign].y + CH / 2, { count: 26, speed: 110, life: 1 });
        setTimeout(() => host.onSolved(), 1700);
      } else {
        setSel({ sign: -1, idx: [] });
        host.onWrong({ x, y }, 'Close… but the letters have to sit together.');
      }
      return;
    }
    setSel({ sign, idx });
  };
  const wrongBush = (x: number, y: number) => host.onWrong({ x, y }, 'No cat in the bush. Just leaves and one confused beetle.');
  const wrongBox = (x: number, y: number) => host.onWrong({ x, y }, 'An empty box. A cat would love it, but it isn’t here.');

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    for (let s = 0; s < SIGNS.length; s++) {
      const sg = SIGNS[s];
      if (inRect(p.x, p.y, { x: sg.x, y: sg.y, w: sg.word.length * CW, h: CH }, 2)) {
        const i = Math.min(sg.word.length - 1, Math.max(0, Math.floor((p.x - sg.x) / CW)));
        scheduleOnRN(tapLetter, s, i, e.x, e.y);
        return;
      }
    }
    if (inRect(p.x, p.y, BUSH)) scheduleOnRN(wrongBush, e.x, e.y);
    else if (inRect(p.x, p.y, BOX)) scheduleOnRN(wrongBox, e.x, e.y);
  });

  const bushT = useDerivedValue(() => [{ translateX: BUSH.x + BUSH.w / 2 }, { translateY: BUSH.y + BUSH.h }, { rotate: Math.sin(clock.value * 1.4) * 0.03 * amp }, { translateX: -(BUSH.x + BUSH.w / 2) }, { translateY: -(BUSH.y + BUSH.h) }]);
  // The cat: a silhouette that pops up from the sign holding the letters.
  const catSign = sel.sign >= 0 ? SIGNS[sel.sign] : SIGNS[0];
  const catX = catSign.x + ((sel.idx.length ? Math.min(...sel.idx) : 3) + 1.5) * CW;
  const catY = catSign.y - 2;
  const catT = useDerivedValue(() => [{ translateX: catX }, { translateY: catY + (1 - cat.value) * 20 }, { scale: Math.max(0.01, cat.value) }]);
  const tailT = useDerivedValue(() => [{ rotate: Math.sin(clock.value * 3) * 0.25 * amp }]);

  return (
    <SceneView
      scene={scene}
      gesture={tap}
      label="A quiet street with a school sign reading EDUCATION, a bakery sign, a signpost reading LOCATION, a cardboard box and a bush. No cat is drawn."
      overlay={SIGNS.map((sg, s) =>
        sg.word.split('').map((ch, i) => {
          const on = sel.sign === s && sel.idx.includes(i);
          return (
            <SceneBox key={`${s}-${i}`} scene={scene} x={sg.x + i * CW} y={sg.y} w={CW} h={CH}>
              <SceneText size={20} color={on ? colors.gold : s === 1 ? violet.ink : violet.paper}>
                {ch}
              </SceneText>
            </SceneBox>
          );
        }),
      )}
    >
      <VioletSky />
      {/* street */}
      <Path path="M -200 480 L 560 480 L 560 900 L -200 900 Z" color="#1D1740" />
      <Path path="M -200 486 L 560 486" color="rgba(237,234,246,0.08)" style="stroke" strokeWidth={2} />
      {/* school building */}
      <Shape path="M 20 160 L 20 480 L 206 480 L 206 160 Z" color="#2B2452" rimOpacity={0.3} />
      <Shape path="M 8 164 L 113 100 L 218 164 Z" color="#3A3170" rimOpacity={0.3} />
      {[40, 96, 152].map((x) => (
        <Path key={x} path={roundRect(x, 196, 34, 44, 4)} color="#F2C14E" opacity={0.25} />
      ))}
      <Path path={roundRect(88, 396, 50, 84, 6)} color="#1A1540" />
      {/* bakery shop */}
      <Shape path="M 214 186 L 214 480 L 380 480 L 380 186 Z" color="#33284F" rimOpacity={0.3} />
      <Path path={roundRect(236, 260, 90, 60, 6)} color="#F2C14E" opacity={0.2} />
      {/* EDUCATION board */}
      <Path path={roundRect(SIGNS[0].x - 8, SIGNS[0].y - 4, SIGNS[0].word.length * CW + 16, CH + 8, 6)} color="#1A1540" />
      <Path path={roundRect(SIGNS[0].x - 8, SIGNS[0].y - 4, SIGNS[0].word.length * CW + 16, CH + 8, 6)} color={colors.goldSoft} style="stroke" strokeWidth={1.2} />
      {/* BAKERY awning sign */}
      <Path path={roundRect(SIGNS[2].x - 6, SIGNS[2].y - 4, SIGNS[2].word.length * CW + 12, CH + 8, 6)} color="#7A3E58" />
      {/* LOCATION signpost */}
      <Path path={roundRect(SIGNS[1].x + 80, SIGNS[1].y + 30, 8, 132, 3)} color="#8E7CB8" />
      <Shape
        path={`M ${SIGNS[1].x - 8} ${SIGNS[1].y - 6} L ${SIGNS[1].x + SIGNS[1].word.length * CW + 4} ${SIGNS[1].y - 6} L ${SIGNS[1].x + SIGNS[1].word.length * CW + 20} ${SIGNS[1].y + CH / 2} L ${SIGNS[1].x + SIGNS[1].word.length * CW + 4} ${SIGNS[1].y + CH + 6} L ${SIGNS[1].x - 8} ${SIGNS[1].y + CH + 6} Z`}
        color="#F2C14E"
        rimOpacity={0.2}
      />
      {/* chips behind selected letters, so gold letters read on any sign */}
      {sel.sign >= 0 &&
        sel.idx.map((i) => (
          <Path key={i} path={roundRect(SIGNS[sel.sign].x + i * CW + 1, SIGNS[sel.sign].y - 1, CW - 2, CH + 2, 5)} color={violet.ink} />
        ))}
      {/* box and bush (decoys) */}
      <Shape path={`M ${BOX.x} ${BOX.y + 10} L ${BOX.x + BOX.w} ${BOX.y + 10} L ${BOX.x + BOX.w} ${BOX.y + BOX.h} L ${BOX.x} ${BOX.y + BOX.h} Z`} color="#9A7450" rimOpacity={0.3} />
      <Path path={`M ${BOX.x} ${BOX.y + 10} L ${BOX.x + 16} ${BOX.y - 4} L ${BOX.x + BOX.w + 10} ${BOX.y} L ${BOX.x + BOX.w} ${BOX.y + 10} Z`} color="#B48A60" />
      <Group transform={bushT}>
        <Shape path={`${ellipse(BUSH.x + 26, BUSH.y + 28, 30, 24)} ${ellipse(BUSH.x + 60, BUSH.y + 22, 32, 28)}`} color="#2F5A4A" rimOpacity={0.3} />
      </Group>
      {/* the cat */}
      <Group transform={catT}>
        <Path path="M -16 0 Q -18 -22 -8 -28 L -12 -40 L -2 -31 Q 0 -32 2 -31 L 12 -40 L 8 -28 Q 18 -22 16 0 Z" color={colors.gold} />
        <Group transform={tailT} origin={{ x: 14, y: -4 }}>
          <Path path="M 14 -4 Q 30 -10 26 -30" color={colors.gold} style="stroke" strokeWidth={4} strokeCap="round" />
        </Group>
        <Path path="M -6 -18 L -3 -18 M 3 -18 L 6 -18" color={violet.ink} style="stroke" strokeWidth={2} strokeCap="round" />
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level16: LevelDef = {
  id: 16,
  chapter: 2,
  title: { en: 'Hidden Cat', hi: 'छिपी बिल्ली' },
  prompt: { en: 'Find the cat.', hi: 'बिल्ली ढूँढो।' },
  hints: [
    'No cat is drawn here. But one is written.',
    'Read the signs slowly. A cat can hide inside a word.',
    'On the EDUCATION or LOCATION sign, tap the letters C, A and T that sit together. (Touch only. The answer is written in English letters.)',
  ],
  answer: 'Tap C-A-T inside “eduCATion” or “loCATion”.',
  capabilities: ['touch'],
  wrongLines: ['Not a whisker.', 'No cat there.', 'Keep reading the street.'],
  idle: 'The bush sways in a soft breeze; school windows glow warmly.',
  flourish: 'The letters C-A-T glow gold and a golden cat pops up out of the sign, flicking its tail.',
  Content: HiddenCat,
};
