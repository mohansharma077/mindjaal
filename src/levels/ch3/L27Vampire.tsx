import { BlurMask, Circle, Group, Path, Rect } from '@shopify/react-native-skia';
import React, { useRef } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { colors } from '../../theme';
import { roundRect, Shape, Sky, Stars } from '../art';
import { inRect, teal, TealSky, useDeviceEvent } from './common';

const SUN_HOME = { x: 84, y: 110 };
const MOON_HOME = { x: 350, y: 72 }; // peeking in from the right edge
const DOOR = { x: 150, y: 318, w: 60, h: 112 };
/** Lux below which the light sensor counts as covered. */
export const DARK_LUX = 8;

/**
 * "Off-screen" for the sun: a finger can't leave the glass, so reaching the
 * very edge of the scene (or flinging towards it) is enough.
 */
export function isOffScreen(x: number, y: number): boolean {
  'worklet';
  return x < 14 || x > 346 || y < 14;
}

function Vampire({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const sun = useSharedValue({ ...SUN_HOME });
  const moon = useSharedValue({ ...MOON_HOME });
  const sunGone = useSharedValue(0);
  const moonIn = useSharedValue(0);
  const night = useSharedValue(0);
  const out = useSharedValue(0);
  const dragging = useSharedValue(0); // 1 sun, 2 moon
  const off = useSharedValue({ x: 0, y: 0 });
  const done = useSharedValue(false);
  const darkSince = useRef<number | null>(null);
  const amp = host.reducedMotion ? 0 : 1;

  const nightFalls = () => {
    if (done.get()) return;
    done.set(true);
    night.set(withTiming(1, { duration: 1200 }));
    out.set(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.cubic) }));
    host.audio.play('whoosh', { volume: 0.4, rate: 0.6 });
    setTimeout(() => {
      host.audio.play('chime', { volume: 0.5 });
      host.haptics.click();
      burst.burst(180, 330, { count: 34, speed: 120, life: 1.2 });
    }, 1300);
    setTimeout(() => host.onSolved(), 2700);
  };

  // System dark mode is the phone saying "night".
  useDeviceEvent(host, 'darkMode', ({ dark }) => {
    if (dark) nightFalls();
  });
  // Covering the light sensor for a moment makes it dark too.
  useDeviceEvent(host, 'light', ({ lux }) => {
    const now = Date.now();
    if (lux < DARK_LUX) {
      darkSince.current ??= now;
      night.set(withTiming(0.6, { duration: 300 }));
      if (now - darkSince.current > 700) nightFalls();
    } else {
      darkSince.current = null;
      if (!done.get()) night.set(withTiming(sunGone.get() * 0.5, { duration: 300 }));
    }
  });

  const say = (msg: string) => host.whisper(msg);
  const sunSet = () => {
    host.audio.play('whoosh', { volume: 0.35 });
    if (moonIn.get()) nightFalls();
    else say('Getting darker… but the sky looks empty.');
  };
  const moonRise = () => {
    host.audio.play('pluck', { volume: 0.4, rate: 0.8 });
    if (sunGone.get()) nightFalls();
    else say('The moon is up, but the sun is still blazing.');
  };

  const pan = Gesture.Pan()
    .minDistance(4)
    .onBegin((e) => {
      if (done.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      if (!sunGone.value && dist(p.x, p.y, sun.value.x, sun.value.y) < 46) {
        dragging.value = 1;
        off.value = { x: sun.value.x - p.x, y: sun.value.y - p.y };
      } else if (!moonIn.value && dist(p.x, p.y, moon.value.x, moon.value.y) < 46) {
        dragging.value = 2;
        off.value = { x: moon.value.x - p.x, y: moon.value.y - p.y };
      } else dragging.value = 0;
    })
    .onUpdate((e) => {
      if (!dragging.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      const q = { x: p.x + off.value.x, y: p.y + off.value.y };
      if (dragging.value === 1) {
        sun.value = q;
        night.set(Math.max(0, Math.min(0.5, (dist(q.x, q.y, 180, 200) - 120) / 300)));
      } else moon.value = q;
    })
    .onEnd((e) => {
      if (dragging.value === 1) {
        // a fling counts if it would carry the sun past an edge
        const k = 0.25 / scene.frame.value.s;
        const fx = sun.value.x + e.velocityX * k;
        const fy = sun.value.y + e.velocityY * k;
        if (isOffScreen(sun.value.x, sun.value.y) || isOffScreen(fx, fy)) {
          sun.set(withTiming({ x: sun.value.x + (sun.value.x < 180 ? -160 : 160), y: Math.min(sun.value.y, 40) - 140 }, { duration: 500 }));
          sunGone.set(1);
          night.set(withTiming(0.5));
          scheduleOnRN(sunSet);
        } else {
          sun.value = withSpring({ ...SUN_HOME });
          night.set(withTiming(0));
          scheduleOnRN(host.onWrong, undefined, 'The sun won’t set where you left it.');
        }
      } else if (dragging.value === 2) {
        const m = moon.value;
        if (m.x > 30 && m.x < 330 && m.y > 20 && m.y < 260) {
          moonIn.value = 1;
          scheduleOnRN(moonRise);
        } else moon.value = withSpring({ ...MOON_HOME });
      }
    })
    .onFinalize(() => {
      dragging.value = 0;
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (inRect(p.x, p.y, DOOR, 10)) scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'He’s not coming out in this light.');
    else if (!sunGone.value && dist(p.x, p.y, sun.value.x, sun.value.y) < 46) scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'Ouch. Bright. Try moving it instead.');
    else if (inRect(p.x, p.y, { x: 90, y: 220, w: 180, h: 220 })) scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'Knock knock. “Come back after sunset!”');
  });
  const gesture = Gesture.Exclusive(pan, tap);

  const dayO = useDerivedValue(() => 1 - night.value);
  const sunX = useDerivedValue(() => sun.value.x);
  const sunY = useDerivedValue(() => sun.value.y);
  const sunO = useDerivedValue(() => 1 - sunGone.value);
  const moonT = useDerivedValue(() => [{ translateX: moon.value.x }, { translateY: moon.value.y + (moonIn.value || done.value ? 0 : Math.sin(clock.value * 1.2) * 2 * amp) }]);
  const starsO = useDerivedValue(() => night.value);
  const windowO = useDerivedValue(() => 0.2 + night.value * 0.7);
  const vampT = useDerivedValue(() => [{ translateX: 180 + out.value * 0 }, { translateY: 400 + out.value * 22 }, { scale: 0.75 + out.value * 0.35 }]);
  const peekX = useDerivedValue(() => (out.value > 0 ? 0 : Math.sin(clock.value * 0.9) * 6 * amp));
  const peekT = useDerivedValue(() => [{ translateX: peekX.value }]);
  const capeO = useDerivedValue(() => out.value);
  const batsT = useDerivedValue(() => [{ translateX: out.value * 40 }, { translateY: -out.value * 60 }]);
  const batsO = useDerivedValue(() => Math.max(0, out.value - 0.4) * 1.6);

  return (
    <SceneView
      scene={scene}
      gesture={gesture}
      label="A small stone castle in bright daylight. A pale vampire peeks out from the shadow of its doorway. The sun shines on the left, and the edge of a moon peeks in at the top right corner."
    >
      <TealSky />
      <Stars clock={clock} opacity={starsO} count={36} />
      <Sky top="#7FC8D8" bottom="#D9F1F0" opacity={dayO} />
      {/* sun */}
      <Group opacity={sunO}>
        <Circle cx={sunX} cy={sunY} r={56} color="#FFE7A0" opacity={0.45}>
          <BlurMask blur={22} style="normal" />
        </Circle>
        <Circle cx={sunX} cy={sunY} r={30} color="#FFD45C" />
      </Group>
      {/* moon */}
      <Group transform={moonT}>
        <Circle cx={0} cy={0} r={40} color="#E9F4FF" opacity={0.25}>
          <BlurMask blur={16} style="normal" />
        </Circle>
        <Circle cx={0} cy={0} r={24} color="#EEF3F7" />
        <Circle cx={-7} cy={-4} r={5} color="#D2DCE4" />
        <Circle cx={6} cy={8} r={3.5} color="#D2DCE4" />
      </Group>
      {/* hill and castle */}
      <Path path="M -400 470 Q 180 400 760 470 L 760 900 L -400 900 Z" color="#2E5B4C" />
      <Shape path={roundRect(96, 250, 168, 190, 4)} color="#6E7C88" rimOpacity={0.4} />
      {[96, 132, 168, 204, 240].map((x) => (
        <Shape key={x} path={roundRect(x, 232, 24, 24, 2)} color="#6E7C88" rimOpacity={0.4} />
      ))}
      <Shape path={roundRect(70, 210, 44, 230, 4)} color="#7C8A96" rimOpacity={0.4} />
      <Shape path={roundRect(246, 210, 44, 230, 4)} color="#7C8A96" rimOpacity={0.4} />
      <Path path="M 64 212 L 92 166 L 120 212 Z M 240 212 L 268 166 L 296 212 Z" color="#5A3B5E" />
      <Group opacity={windowO}>
        <Rect x={84} y={250} width={16} height={24} color={teal.warm} />
        <Rect x={260} y={250} width={16} height={24} color={teal.warm} />
      </Group>
      {/* doorway */}
      <Path path={`M ${DOOR.x} ${DOOR.y + DOOR.h} L ${DOOR.x} ${DOOR.y + 24} Q ${DOOR.x + DOOR.w / 2} ${DOOR.y - 14} ${DOOR.x + DOOR.w} ${DOOR.y + 24} L ${DOOR.x + DOOR.w} ${DOOR.y + DOOR.h} Z`} color="#120A18" />
      {/* the vampire: peeking from the shadow, then stepping out */}
      <Group transform={vampT}>
        <Group transform={peekT}>
          <Path path="M -22 0 L -16 -48 Q 0 -60 16 -48 L 22 0 Z" color="#2A1430" />
          <Group opacity={capeO}>
            <Path path="M -34 0 L -24 -52 L -10 -40 L 10 -40 L 24 -52 L 34 0 Z" color="#5B1E3A" />
            <Path path="M -24 -52 L -10 -40 L 10 -40 L 24 -52 L 16 -44 L -16 -44 Z" color="#C0304E" />
          </Group>
          <Circle cx={0} cy={-62} r={14} color="#DCE6EA" />
          <Path path="M -14 -66 Q 0 -86 14 -66 L 0 -72 Z" color="#1B1020" />
          <Circle cx={-5} cy={-63} r={2.4} color="#B0263E" />
          <Circle cx={5} cy={-63} r={2.4} color="#B0263E" />
          <Path path="M -5 -55 Q 0 -51 5 -55" color="#5B1E3A" style="stroke" strokeWidth={1.4} />
          <Path path="M -3 -54 L -2 -51 L -1 -54 M 1 -54 L 2 -51 L 3 -54" color="#FFFFFF" style="stroke" strokeWidth={1} />
        </Group>
      </Group>
      {/* bats leaving with him */}
      <Group transform={batsT} opacity={batsO}>
        {[
          [120, 300],
          [236, 280],
          [200, 250],
        ].map(([x, y], i) => (
          <Path key={i} path={`M ${x - 10} ${y} Q ${x - 5} ${y - 8} ${x} ${y} Q ${x + 5} ${y - 8} ${x + 10} ${y} Q ${x} ${y + 4} ${x - 10} ${y} Z`} color="#1B1020" />
        ))}
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level27: LevelDef = {
  id: 27,
  chapter: 3,
  title: { en: 'The Vampire', hi: 'पिशाच' },
  prompt: { en: 'Let the vampire come out.', hi: 'पिशाच को बाहर आने दो।' },
  hints: [
    'He hates light. When does a vampire go out?',
    'Make it night. Your phone has a dark side, and a light sensor near the top.',
    'Switch your phone to dark mode (if it’s already dark, switch it off and on), or cover the light sensor near the top of the screen. Touch only: drag the sun off the screen, then drag the moon into the sky.',
  ],
  answer: 'Turn on system dark mode or cover the light sensor (or drag the sun away and the moon in).',
  capabilities: ['darkMode', 'light', 'drag', 'touch'],
  wrongLines: ['He’s not coming out in this light.', 'Knock knock. “Come back after sunset!”', 'The sun won’t set where you left it.', 'Ouch. Bright. Try moving it instead.'],
  idle: 'The vampire sways in and out of the doorway’s shadow while the sun glows and the moon peeks in at the corner.',
  flourish: 'Night falls over the sky, stars appear, the castle windows glow, and the vampire steps out in his cape as bats flutter up.',
  Content: Vampire,
};
