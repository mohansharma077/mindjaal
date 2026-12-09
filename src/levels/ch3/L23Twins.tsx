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
import { SceneText, teal, TealSky } from './common';

export const BABIES = [
  { x: 96, y: 300 },
  { x: 264, y: 300 },
];
/** Both babies must be touched within this many ms of each other. */
export const TOGETHER_MS = 300;

/** True when the two latest touches (one per baby, ms) were close enough together. */
export function wokeTogether(lastTouch: readonly number[]): boolean {
  'worklet';
  return lastTouch[0] > 0 && lastTouch[1] > 0 && Math.abs(lastTouch[0] - lastTouch[1]) <= TOGETHER_MS;
}

export function babyAt(x: number, y: number): number {
  'worklet';
  for (let i = 0; i < BABIES.length; i++) if (dist(x, y, BABIES[i].x, BABIES[i].y) < 72) return i;
  return -1;
}

function Twins({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const awake0 = useSharedValue(0);
  const awake1 = useSharedValue(0);
  const happy = useSharedValue(0);
  const spin = useSharedValue(0);
  const done = useSharedValue(false);
  const last = useSharedValue([0, 0]); // scene-clock ms of each baby's latest touch
  const amp = host.reducedMotion ? 0 : 1;
  const awake = [awake0, awake1];

  const solve = () => {
    done.set(true);
    awake0.set(withSpring(1));
    awake1.set(withSpring(1));
    happy.set(withTiming(1, { duration: 500 }));
    spin.set(withTiming(6, { duration: 2400 }));
    host.audio.play('chime', { volume: 0.5 });
    host.haptics.click();
    BABIES.forEach((b) => burst.burst(b.x, b.y - 30, { count: 22, speed: 110, life: 1.1 }));
    setTimeout(() => host.onSolved(), 1900);
  };

  // one baby stirs, sees the other still asleep, and dozes off again
  const stir = (i: number) => {
    host.audio.play('pluck', { volume: 0.35, rate: i ? 1.3 : 1.1 });
    awake[i].set(withSequence(withTiming(1, { duration: 150 }), withTiming(1, { duration: 700 }), withTiming(0, { duration: 500 })));
    setTimeout(() => {
      if (!done.get()) host.onWrong(undefined, i ? 'One awake is just a nap break.' : 'She peeked at her twin and went back to sleep.');
    }, TOGETHER_MS + 60);
  };

  // every finger counts on its own, so two fingers at once reach both cribs
  const fingers = Gesture.Manual()
    .onTouchesDown((e) => {
      const f = scene.frame.value;
      for (const t of e.changedTouches) {
        const p = toScene(f, t.x, t.y);
        const b = babyAt(p.x, p.y);
        if (b < 0 || done.value) continue;
        const l = last.value.slice();
        l[b] = 1 + clock.value * 1000;
        last.set(l);
        if (wokeTogether(l)) {
          done.set(true);
          scheduleOnRN(solve);
          return;
        }
        scheduleOnRN(stir, b);
      }
    })
    .onTouchesUp((e, m) => {
      if (e.numberOfTouches - e.changedTouches.length <= 0) m.end();
    })
    .onTouchesCancelled((_e, m) => m.end());

  const mobileT = useDerivedValue(() => [{ translateX: 180 }, { translateY: 112 }, { rotate: spin.value + Math.sin(clock.value * 0.8) * 0.15 * amp }]);

  const babyParts = (i: number) => {
    const b = BABIES[i];
    return { b, a: awake[i] };
  };

  return (
    <SceneView
      scene={scene}
      gesture={fingers}
      label="A nursery at night with two cribs side by side. A baby sleeps in each one, and a mobile of stars hangs between them."
      overlay={
        <>
          {[0, 1].map((i) => (
            <Zz key={i} scene={scene} x={BABIES[i].x + 18} clock={clock} awake={awake[i]} phase={i * 1.3} />
          ))}
        </>
      }
    >
      <TealSky />
      <Path path={ellipse(180, 440, 170, 18)} color="rgba(0,0,0,0.3)" />
      {/* mobile */}
      <Path path="M 180 60 L 180 110" color={teal.metalHi} style="stroke" strokeWidth={1.4} />
      <Group transform={mobileT}>
        <Path path="M -60 0 L 60 0" color={teal.metalHi} style="stroke" strokeWidth={1.4} />
        {[-60, -20, 20, 60].map((x, k) => (
          <Group key={x}>
            <Path path={`M ${x} 0 L ${x} ${22 + (k % 2) * 12}`} color={teal.metalHi} style="stroke" strokeWidth={1} />
            <Circle cx={x} cy={30 + (k % 2) * 12} r={7} color={k % 2 ? colors.gold : teal.glow} />
          </Group>
        ))}
      </Group>
      {[0, 1].map((i) => {
        const { b, a } = babyParts(i);
        return <Baby key={i} x={b.x} y={b.y} awake={a} happy={happy} clock={clock} amp={amp} girl={i === 0} />;
      })}
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

function Baby({ x, y, awake, happy, clock, amp, girl }: {
  x: number;
  y: number;
  awake: ReturnType<typeof useSharedValue<number>>;
  happy: ReturnType<typeof useSharedValue<number>>;
  clock: ReturnType<typeof useSharedValue<number>>;
  amp: number;
  girl: boolean;
}) {
  const breathe = useDerivedValue(() => [{ translateX: x }, { translateY: y - awake.value * 14 + Math.sin(clock.value * 1.6 + x) * 1.5 * amp }]);
  const eyes = useDerivedValue(() => {
    const o = awake.value;
    if (o < 0.5) return 'M -12 -2 Q -8 1 -4 -2 M 4 -2 Q 8 1 12 -2';
    return `${ellipse(-8, -3, 3, 3.6)} ${ellipse(8, -3, 3, 3.6)}`;
  });
  const eyeStyle = useDerivedValue<'fill' | 'stroke'>(() => (awake.value < 0.5 ? 'stroke' : 'fill'));
  const mouth = useDerivedValue(() => (happy.value > 0.5 ? 'M -6 7 Q 0 14 6 7 Z' : awake.value > 0.5 ? 'M -2.5 8 Q 0 11 2.5 8 Z' : 'M -2 8 Q 0 9 2 8'));
  const glowO = useDerivedValue(() => happy.value * 0.4);
  return (
    <Group>
      {/* crib */}
      <Shape path={roundRect(x - 74, y - 6, 148, 96, 10)} color="#2F5A62" rimOpacity={0.4} />
      <Group transform={breathe}>
        <Circle cx={0} cy={0} r={46} color={colors.gold} opacity={glowO}>
          <BlurMask blur={14} style="normal" />
        </Circle>
        {/* blanket */}
        <Shape path="M -44 20 Q 0 2 44 20 L 44 46 L -44 46 Z" color={girl ? '#E7A1B5' : '#8FC9E8'} rimOpacity={0.3} />
        {/* head */}
        <Circle cx={0} cy={0} r={22} color="#F2C9A5" />
        <Path path={girl ? 'M -14 -16 Q 0 -30 14 -16 Q 6 -22 0 -21 Q -8 -22 -14 -16 Z' : 'M -4 -21 Q 0 -30 5 -21'} color="#5A3A2A" style={girl ? 'fill' : 'stroke'} strokeWidth={2} />
        <Path path={eyes} color="#2A1E1A" style={eyeStyle} strokeWidth={1.8} strokeCap="round" />
        <Path path={mouth} color="#B5555E" style="fill" />
        <Circle cx={-13} cy={5} r={3} color={colors.rose} opacity={0.4} />
        <Circle cx={13} cy={5} r={3} color={colors.rose} opacity={0.4} />
      </Group>
      {/* crib bars in front */}
      {Array.from({ length: 9 }, (_, k) => (
        <Path key={k} path={`M ${x - 64 + k * 16} ${y + 26} L ${x - 64 + k * 16} ${y + 88}`} color="#3E727B" style="stroke" strokeWidth={4} strokeCap="round" />
      ))}
      <Shape path={roundRect(x - 76, y + 20, 152, 8, 4)} color="#4C8790" rimOpacity={0.4} />
    </Group>
  );
}

function Zz({ scene, x, clock, awake, phase }: {
  scene: ReturnType<typeof useScene>;
  x: number;
  clock: ReturnType<typeof useSharedValue<number>>;
  awake: ReturnType<typeof useSharedValue<number>>;
  phase: number;
}) {
  const y = useDerivedValue(() => 240 - ((clock.value * 12 + phase * 20) % 40));
  const o = useDerivedValue(() => (1 - awake.value) * (1 - ((clock.value * 12 + phase * 20) % 40) / 40));
  return (
    <SceneBox scene={scene} x={x} y={y} w={40} h={30} opacity={o}>
      <SceneText size={16} color={teal.paper}>
        z Z
      </SceneText>
    </SceneBox>
  );
}

export const level23: LevelDef = {
  id: 23,
  chapter: 3,
  title: { en: 'The Twins', hi: 'जुड़वाँ' },
  prompt: { en: 'Wake up both babies.', hi: 'दोनों बच्चों को जगाओ।' },
  hints: [
    'Twins do everything together.',
    'Waking one at a time doesn’t work: the other is still asleep, so the first dozes off again.',
    'Touch both babies at the same moment with two fingers. Touch only (one finger): tap one baby and then the other within a third of a second.',
  ],
  answer: 'Touch both babies at the same time (or two taps within 300 ms).',
  capabilities: ['multitouch', 'touch'],
  wrongLines: ['One awake is just a nap break.', 'She peeked at her twin and went back to sleep.', 'Shh. Twins wake up together or not at all.', 'He yawned. That’s all.'],
  idle: 'Both babies breathe slowly under their blankets while little “z Z” letters drift up; the star mobile sways.',
  flourish: 'Both babies sit up giggling, the mobile spins, and gold stars burst from each crib.',
  Content: Twins,
};
