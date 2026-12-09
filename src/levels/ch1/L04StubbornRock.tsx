import { BlurMask, Circle, Group, Path } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withSequence, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, dist } from '../../game/geometry';
import { colors, spring } from '../../theme';
import { Ground, RIM, Shape, Sky, ellipse } from '../art';

const GROUND = 450;
const ROCK = { x: 226, y: 404 };
const FULCRUM = { x: 130, y: 438, r: 12 };
const PLANK_LEN = 150;
const NEAR = 45.7; // plank length from fulcrum to the end under the rock
const SET_ANGLE = 0.405; // radians: near end down under the rock, far end up
const LOOSE = { x: 92, y: 506 };

type Phase = 0 | 1 | 2; // loose, set as a lever, levered

function StubbornRock({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const sparkle = useParticles(clock);
  // Plank transform: pivot (px, py) + angle, drawn from `left` to `left + PLANK_LEN` along its axis.
  const px = useSharedValue(LOOSE.x);
  const py = useSharedValue(LOOSE.y);
  const angle = useSharedValue(0);
  const left = useSharedValue(-75);
  const phase = useSharedValue<Phase>(0);
  const dragging = useSharedValue(false);
  const off = useSharedValue({ x: 0, y: 0 });
  const rockX = useSharedValue(0);
  const rockRot = useSharedValue(0);
  const wiggle = useSharedValue(0);
  const key = useSharedValue(0);

  const farEnd = () => {
    'worklet';
    const l = left.value;
    return { x: px.value + Math.cos(angle.value) * l, y: py.value + Math.sin(angle.value) * l };
  };

  const onSet = () => {
    host.audio.play('thud', { volume: 0.6 });
    host.haptics.click();
  };
  const onLever = () => {
    host.audio.play('rumble');
    host.haptics.heavy();
    setTimeout(() => {
      host.audio.play('chime', { volume: 0.35, rate: 1.3 });
      sparkle.burst(250, 430, { count: 26, speed: 90, life: 1, size: 2, gravity: -40 });
    }, 700);
    setTimeout(() => host.onSolved(), 1900);
  };
  const rockWrong = (x: number, y: number) => host.onWrong({ x, y });
  const tick = () => host.haptics.tick();

  const pan = Gesture.Pan()
    .minDistance(3)
    .onBegin((e) => {
      if (phase.value !== 0) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      // plank's bounding box while loose
      if (Math.abs(p.x - (px.value + left.value + 75)) < 85 && Math.abs(p.y - py.value) < 24) {
        dragging.value = true;
        off.value = { x: px.value - p.x, y: py.value - p.y };
        scheduleOnRN(tick);
      }
    })
    .onUpdate((e) => {
      if (!dragging.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      px.value = clamp(p.x + off.value.x, 0, 360);
      py.value = clamp(p.y + off.value.y, 300, 540);
    })
    .onFinalize(() => {
      if (!dragging.value) return;
      dragging.value = false;
      const cx = px.value + left.value + 75; // plank centre
      const cy = py.value;
      // Close enough to the rock's left edge and the log? It becomes a lever.
      if (dist(cx, cy, 104, 420) < 70) {
        phase.value = 1;
        // re-anchor at the fulcrum without a visible jump, then spring into place
        left.value = -(PLANK_LEN - NEAR);
        px.value = cx + (PLANK_LEN - NEAR - 75);
        px.value = withSpring(FULCRUM.x, spring);
        py.value = withSpring(FULCRUM.y - FULCRUM.r, spring);
        angle.value = withSpring(SET_ANGLE, spring);
        scheduleOnRN(onSet);
      } else {
        py.value = withSpring(Math.max(py.value, GROUND + 40), spring);
      }
    });

  const tap = Gesture.Tap().onEnd((e) => {
    const p = toScene(scene.frame.value, e.x, e.y);
    if (phase.value === 1) {
      const f = farEnd();
      if (dist(p.x, p.y, f.x, f.y) < 46) {
        phase.value = 2;
        angle.value = withTiming(-0.12, { duration: 380, easing: Easing.in(Easing.cubic) });
        rockX.value = withTiming(150, { duration: 1100, easing: Easing.out(Easing.cubic) });
        rockRot.value = withTiming(1.4, { duration: 1100, easing: Easing.out(Easing.cubic) });
        key.value = withTiming(1, { duration: 1400 });
        scheduleOnRN(onLever);
        return;
      }
    }
    if (phase.value < 2 && dist(p.x, p.y, ROCK.x, ROCK.y) < 62) {
      wiggle.value = withSequence(withTiming(1, { duration: 60 }), withTiming(-1, { duration: 80 }), withSpring(0, spring));
      scheduleOnRN(rockWrong, e.x, e.y);
    }
  });

  const gesture = Gesture.Race(pan, tap);

  const plankT = useDerivedValue(() => [{ translateX: px.value }, { translateY: py.value }, { rotate: angle.value }]);
  const plankPath = useDerivedValue(() => {
    const l = left.value;
    return `M ${l} -12 L ${l + PLANK_LEN} -12 L ${l + PLANK_LEN} 0 L ${l} 0 Z`;
  });
  const rockT = useDerivedValue(() => [
    { translateX: ROCK.x + rockX.value + wiggle.value * 2 },
    { translateY: ROCK.y },
    { rotate: rockRot.value + wiggle.value * 0.02 },
  ]);
  const keyY = useDerivedValue(() => 444 - key.value * 70 + Math.sin(clock.value * 2) * 3 * key.value);
  const keyT = useDerivedValue(() => [{ translateX: 250 }, { translateY: keyY.value }, { rotate: key.value * Math.PI * 2 }]);
  const keyGlow = useDerivedValue(() => 0.3 + 0.7 * key.value);
  const glint = useDerivedValue(() => 0.4 + 0.6 * Math.max(0, Math.sin(clock.value * 2.4)));
  const hintGlow = useDerivedValue(() => (phase.value === 1 ? 0.35 + 0.35 * Math.sin(clock.value * 4) : 0));
  const farX = useDerivedValue(() => px.value + Math.cos(angle.value) * left.value);
  const farY = useDerivedValue(() => py.value + Math.sin(angle.value) * left.value);

  return (
    <SceneView scene={scene} gesture={gesture} label="A big rock sits on the ground with a key glinting underneath. A plank lies nearby and a small log rests by the rock.">
      <Sky top="#7FB4D9" bottom="#D9EBF2" />
      <Path path="M -200 380 Q 80 300 220 360 T 560 340 L 560 900 L -200 900 Z" color="#8DB48A" opacity={0.6} />
      <Ground y={GROUND} color="#6E8F55" top="#86A867" />
      {/* key (hidden under rock until it rolls away) */}
      <Group transform={keyT}>
        <Circle cx={0} cy={0} r={14} color={colors.gold} opacity={keyGlow}>
          <BlurMask blur={8} style="normal" />
        </Circle>
        <Path path="M -10 0 a 6 6 0 1 0 12 0 a 6 6 0 1 0 -12 0 M 2 -1.5 L 16 -1.5 L 16 5 L 13 5 L 13 1.5 L 10 1.5 L 10 4 L 7 4 L 7 1.5 L 2 1.5 Z" color={colors.gold} />
      </Group>
      <Circle cx={262} cy={446} r={2} color="#FFF6D8" opacity={glint} />
      {/* rock */}
      <Group transform={rockT}>
        <Shape path="M -62 44 Q -70 -10 -30 -40 Q 10 -60 46 -34 Q 72 -10 64 44 Z" color="#7D7A8C" />
        <Path path="M -30 -20 Q -10 -34 14 -28" color="#9C99AC" style="stroke" strokeWidth={4} strokeCap="round" />
        <Path path="M 20 10 Q 34 0 44 14" color="#5F5C6E" style="stroke" strokeWidth={3} strokeCap="round" />
      </Group>
      {/* log fulcrum */}
      <Shape path={ellipse(FULCRUM.x, FULCRUM.y, FULCRUM.r + 3, FULCRUM.r)} color="#7A5234" />
      <Path path={ellipse(FULCRUM.x + 6, FULCRUM.y, 5, 7)} color="#B98A5E" />
      {/* plank */}
      <Group transform={plankT}>
        <Path path={plankPath} color="#B07B4A" />
        <Path path={plankPath} color={RIM} style="stroke" strokeWidth={1.2} opacity={0.6} />
      </Group>
      <Circle cx={farX} cy={farY} r={14} color={colors.gold} opacity={hintGlow}>
        <BlurMask blur={8} style="normal" />
      </Circle>
      <Path path={sparkle.path} color={colors.gold} />
    </SceneView>
  );
}

export const level4: LevelDef = {
  id: 4,
  chapter: 1,
  title: { en: 'Stubborn Rock', hi: 'ज़िद्दी पत्थर' },
  prompt: { en: 'The key is under the rock.', hi: 'चाबी पत्थर के नीचे है।' },
  hints: [
    'Muscles won’t do it. Physics might.',
    '“Give me a lever long enough…” There’s a plank and a log right there.',
    'Drag the plank onto the log so one end slides under the rock, then tap the plank’s raised far end to lever the rock away. (Touch only.)',
  ],
  answer: 'Make a lever with the plank over the log and press its far end.',
  capabilities: ['drag', 'touch'],
  wrongLines: [
    'It’s had a long day. It’s not moving.',
    'The rock has seen many fingers. It remains unimpressed.',
    'You pushed. The rock pushed back, emotionally.',
    'Geology works on a longer timescale than you.',
  ],
  idle: 'A glint winks from under the rock; once set, the plank’s far end pulses softly.',
  flourish: 'The plank snaps down, the rock rolls away with a rumble and the key spins up in a shower of gold.',
  Content: StubbornRock,
};
