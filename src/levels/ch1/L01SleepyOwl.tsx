import { Circle, Group, Oval, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { colors } from '../../theme';
import { Glow, Shape, Sky, Stars, ellipse } from '../art';

const SUN_R = 30;
const SET_Y = 478; // sun centre below the hill crest = fully set
const OWL = { x: 150, y: 286 };

function SleepyOwl({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const sunX = useSharedValue(268);
  const sunY = useSharedValue(118);
  const grab = useSharedValue(0);
  const off = useSharedValue({ x: 0, y: 0 });
  const eyes = useSharedValue(0);
  const ring = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const night = useDerivedValue(() => Math.min(1, Math.max(0, (sunY.value - 230) / (SET_Y - 230))));

  const solve = () => {
    host.audio.play('hoot');
    host.haptics.click();
    setTimeout(() => host.onSolved(), 1500);
  };
  const tapSun = () => host.whisper('Warm, golden, and very much draggable.');
  const tapOwl = (x: number, y: number) => host.onWrong({ x, y });
  const grabSun = () => host.haptics.tick();

  const pan = Gesture.Pan()
    .minDistance(2)
    .onBegin((e) => {
      const p = toScene(scene.frame.value, e.x, e.y);
      if (!done.value && dist(p.x, p.y, sunX.value, sunY.value) < SUN_R + 22) {
        grab.value = 1;
        off.value = { x: sunX.value - p.x, y: sunY.value - p.y };
        scheduleOnRN(grabSun);
      }
    })
    .onUpdate((e) => {
      if (!grab.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      sunX.value = Math.min(340, Math.max(20, p.x + off.value.x));
      sunY.value = Math.min(540, Math.max(36, p.y + off.value.y));
    })
    .onFinalize(() => {
      if (!grab.value) return;
      grab.value = 0;
      if (sunY.value >= SET_Y - 14 && !done.value) {
        done.value = true;
        sunY.value = withTiming(560, { duration: 600 });
        eyes.value = withTiming(1, { duration: 380, easing: Easing.out(Easing.back(2)) });
        ring.value = withTiming(1, { duration: 1200 });
        scheduleOnRN(solve);
      }
    });

  const tap = Gesture.Tap().onEnd((e) => {
    const p = toScene(scene.frame.value, e.x, e.y);
    if (dist(p.x, p.y, sunX.value, sunY.value) < SUN_R + 10) {
      scheduleOnRN(tapSun);
    } else if (dist(p.x, p.y, OWL.x, OWL.y) < 40 && !done.value) {
      scheduleOnRN(tapOwl, e.x, e.y);
    }
  });

  const gesture = Gesture.Race(pan, tap);

  // Owl breathing and dozing "z"s.
  const owlTransform = useDerivedValue(() => {
    const b = 1 + 0.025 * amp * Math.sin(clock.value * 1.7);
    return [{ translateX: OWL.x }, { translateY: OWL.y + 26 }, { scaleY: b }, { translateX: -OWL.x }, { translateY: -OWL.y - 26 }];
  });
  const zzz = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    if (eyes.value > 0.1) return p.detach();
    for (let i = 0; i < 3; i++) {
      const k = (clock.value * 0.35 + i / 3) % 1;
      const s = 4 + 4 * k;
      const x = OWL.x + 24 + k * 22 + Math.sin(k * 6) * 4 * amp;
      const y = OWL.y - 30 - k * 46;
      p.moveTo(x, y);
      p.lineTo(x + s, y);
      p.lineTo(x, y + s);
      p.lineTo(x + s, y + s);
    }
    return p.detach();
  });
  const zOpacity = useDerivedValue(() => (1 - eyes.value) * 0.8);
  const lidOpacity = useDerivedValue(() => 1 - eyes.value);
  const eyeR = useDerivedValue(() => 9 * eyes.value);
  const pupilR = useDerivedValue(() => 4.2 * eyes.value);
  const ringR = useDerivedValue(() => 30 + ring.value * 90);
  const ringO = useDerivedValue(() => (ring.value > 0 && ring.value < 1 ? 1 - ring.value : 0));
  const sunGlow = useDerivedValue(() => 0.5 * (1 - night.value) + 0.2);
  const cloudX = useDerivedValue(() => ((clock.value * 6 * amp) % 460) - 80);
  const cloudT = useDerivedValue(() => [{ translateX: cloudX.value }]);
  const cloudO = useDerivedValue(() => 0.7 - night.value * 0.5);

  return (
    <SceneView scene={scene} gesture={gesture} label="A sleepy owl on a branch. A sun hangs in the sky above two hills.">
      <Sky top="#F2A65A" bottom="#FFE1A8" />
      <Sky top="#070A18" bottom="#1C2350" opacity={night} />
      <Stars clock={clock} opacity={night} area={{ x: -20, y: -20, w: 400, h: 360 }} />
      <Group transform={cloudT} opacity={cloudO}>
        <Path path="M 60 80 a 20 20 0 0 1 36 -10 a 24 24 0 0 1 44 8 a 16 16 0 0 1 4 30 L 62 108 a 14 14 0 0 1 -2 -28 Z" color="#FFF4DE" />
      </Group>
      {/* sun */}
      <Glow cx={sunX} cy={sunY} r={SUN_R * 2.2} color="#FFD27A" opacity={sunGlow} blur={24} />
      <Circle cx={sunX} cy={sunY} r={SUN_R} color="#FFC94D" />
      <Circle cx={sunX} cy={sunY} r={SUN_R - 7} color="#FFE08A" />
      {/* hills: the sun sets behind these */}
      <Shape path="M -200 470 Q 40 380 200 440 T 560 420 L 560 900 L -200 900 Z" color="#3F2E4F" />
      <Shape path="M -200 500 Q 120 430 260 470 T 560 470 L 560 900 L -200 900 Z" color="#2B2140" />
      <Group opacity={night}>
        <Path path="M -200 470 Q 40 380 200 440 T 560 420 L 560 900 L -200 900 Z" color="#0B0F1E" opacity={0.45} />
      </Group>
      {/* tree */}
      <Shape path="M 82 520 L 78 330 Q 76 250 96 200 L 108 204 Q 94 260 98 330 L 104 520 Z" color="#4A3226" />
      <Shape path="M 96 300 Q 150 300 214 288 L 216 298 Q 150 312 98 314 Z" color="#4A3226" />
      <Shape path="M 30 210 Q 40 140 110 140 Q 170 130 180 190 Q 200 240 140 248 Q 70 262 40 240 Q 20 230 30 210 Z" color="#2F4A3A" rimOpacity={0.35} />
      {/* owl */}
      <Group transform={owlTransform}>
        <Shape path={ellipse(OWL.x, OWL.y, 26, 32)} color="#8A6448" />
        <Path path={ellipse(OWL.x, OWL.y + 8, 17, 20)} color="#C9A27E" />
        <Path path={`M ${OWL.x - 22} ${OWL.y - 22} L ${OWL.x - 16} ${OWL.y - 40} L ${OWL.x - 8} ${OWL.y - 26} Z`} color="#8A6448" />
        <Path path={`M ${OWL.x + 22} ${OWL.y - 22} L ${OWL.x + 16} ${OWL.y - 40} L ${OWL.x + 8} ${OWL.y - 26} Z`} color="#8A6448" />
        {/* open eyes */}
        <Circle cx={OWL.x - 10} cy={OWL.y - 10} r={eyeR} color={colors.gold} />
        <Circle cx={OWL.x + 10} cy={OWL.y - 10} r={eyeR} color={colors.gold} />
        <Circle cx={OWL.x - 10} cy={OWL.y - 10} r={pupilR} color="#1A1206" />
        <Circle cx={OWL.x + 10} cy={OWL.y - 10} r={pupilR} color="#1A1206" />
        {/* closed lids */}
        <Group opacity={lidOpacity}>
          <Path path={`M ${OWL.x - 17} ${OWL.y - 11} Q ${OWL.x - 10} ${OWL.y - 5} ${OWL.x - 3} ${OWL.y - 11}`} color="#3A2618" style="stroke" strokeWidth={2.2} strokeCap="round" />
          <Path path={`M ${OWL.x + 3} ${OWL.y - 11} Q ${OWL.x + 10} ${OWL.y - 5} ${OWL.x + 17} ${OWL.y - 11}`} color="#3A2618" style="stroke" strokeWidth={2.2} strokeCap="round" />
        </Group>
        <Path path={`M ${OWL.x - 4} ${OWL.y - 2} L ${OWL.x + 4} ${OWL.y - 2} L ${OWL.x} ${OWL.y + 5} Z`} color="#E8A23A" />
        <Oval x={OWL.x - 16} y={OWL.y + 28} width={12} height={6} color="#E8A23A" />
        <Oval x={OWL.x + 4} y={OWL.y + 28} width={12} height={6} color="#E8A23A" />
      </Group>
      <Path path={zzz} color={colors.mist} style="stroke" strokeWidth={1.6} opacity={zOpacity} strokeJoin="round" />
      <Circle cx={OWL.x} cy={OWL.y - 10} r={ringR} color={colors.gold} style="stroke" strokeWidth={2} opacity={ringO} />
    </SceneView>
  );
}

export const level1: LevelDef = {
  id: 1,
  chapter: 1,
  title: { en: 'Sleepy Owl', hi: 'नींद में उल्लू' },
  prompt: { en: 'Wake up the owl.', hi: 'उल्लू को जगाओ।' },
  hints: [
    'Owls keep very particular hours.',
    'The owl will wake when it is night. Who controls the daylight here?',
    'Drag the sun down behind the hills. Night falls and the owl opens its eyes. (Touch only.)',
  ],
  answer: 'Drag the sun below the hills.',
  capabilities: ['drag'],
  wrongLines: [
    'Shh. Owls don’t do mornings.',
    'Poking a sleeping owl? Bold strategy.',
    'It mumbled something about “five more hours”.',
    'The owl is dreaming of mice. Let it.',
  ],
  idle: 'The owl breathes slowly, “z”s drift up, a cloud slides across the dusk sky.',
  flourish: 'Night sweeps in, stars twinkle on, the owl’s eyes pop open gold and a hoot ripples out.',
  Content: SleepyOwl,
};
