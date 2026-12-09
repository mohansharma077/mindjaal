import { BlurMask, Circle, Group, Path, Rect, Skia } from '@shopify/react-native-skia';
import React, { useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useFrameCallback, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { colors } from '../../theme';
import { ellipse, roundRect, Shape } from '../art';
import { inRect, teal, TealSky, useDeviceEvent } from './common';

const C = { x: 180, y: 280 };
const BULB = 104; // half height of the glass
/** A two-finger turn past this many radians counts as turning it over. */
export const FLIP_ANGLE = (150 * Math.PI) / 180;

/** Whether a rotation (radians, any sign, any number of turns) leaves the glass upside down. */
export function isUpsideDown(angle: number): boolean {
  const a = ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return Math.abs(a - Math.PI) <= Math.PI - FLIP_ANGLE;
}

function Hourglass({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const angle = useSharedValue(0);
  const startAngle = useSharedValue(0);
  const wobble = useSharedValue(0);
  const flowing = useSharedValue(0); // 1 once flipped
  const run = useSharedValue(0); // 0..1 sand moved to the new bottom
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const flipped = () => {
    host.audio.play('whoosh', { volume: 0.4, rate: 0.9 });
    host.haptics.tick();
  };
  const finish = () => {
    host.audio.play('chime', { volume: 0.5 });
    host.haptics.click();
    burst.burst(C.x, C.y + BULB - 20, { count: 30, speed: 110, life: 1.1 });
    setTimeout(() => host.onSolved(), 1400);
  };

  const turnOver = () => {
    'worklet';
    if (flowing.value) return;
    flowing.value = 1;
    angle.value = withTiming(Math.PI * Math.sign(angle.value || 1), { duration: 700, easing: Easing.out(Easing.back(1.2)) });
    scheduleOnRN(flipped);
  };

  useDeviceEvent(host, 'upsideDown', () => turnOver());

  useFrameCallback((f) => {
    if (!flowing.value || done.value || host.frozen.value) return;
    if (Math.abs(Math.abs(angle.value) - Math.PI) > 0.1) return; // still turning
    run.value = Math.min(1, run.value + Math.min(50, f.timeSincePreviousFrame ?? 16) / 1000 / 4);
    if (run.value >= 1) {
      done.value = true;
      scheduleOnRN(finish);
    }
  });

  const rotate = Gesture.Rotation()
    .onStart(() => {
      startAngle.value = angle.value;
    })
    .onUpdate((e) => {
      if (flowing.value) return;
      angle.set(startAngle.value + e.rotation);
    })
    .onEnd(() => {
      if (flowing.value) return;
      if (isUpsideDown(angle.value)) turnOver();
      else angle.set(withSpring(0));
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (flowing.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (inRect(p.x, p.y, { x: C.x - 70, y: C.y - BULB - 20, w: 140, h: BULB * 2 + 40 })) {
      wobble.value = withSequence(withTiming(0.08, { duration: 70 }), withSpring(0, { stiffness: 300, damping: 6 }));
      scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'Tapping the glass won’t hurry the sand.');
    }
  });

  const oneFinger = Gesture.Pan()
    .maxPointers(1)
    .minDistance(16)
    .onEnd((e) => {
      if (flowing.value) return;
      wobble.value = withSequence(withTiming(Math.sign(e.translationX || 1) * 0.12, { duration: 90 }), withSpring(0, { stiffness: 260, damping: 5 }));
      scheduleOnRN(host.onWrong, undefined, 'It’s heavier than it looks. Try two hands… or two fingers.');
    });

  const gesture = Gesture.Simultaneous(rotate, Gesture.Exclusive(oneFinger, tap));

  // glass and its bulbs in local coordinates (centre at 0,0)
  const glass = useMemo(() => {
    const b = Skia.PathBuilder.Make();
    b.moveTo(-56, -BULB);
    b.cubicTo(-56, -40, -8, -18, -6, 0);
    b.cubicTo(-8, 18, -56, 40, -56, BULB);
    b.lineTo(56, BULB);
    b.cubicTo(56, 40, 8, 18, 6, 0);
    b.cubicTo(8, -18, 56, -40, 56, -BULB);
    b.close();
    return b.detach();
  }, []);

  const T = useDerivedValue(() => [{ translateX: C.x }, { translateY: C.y }, { rotate: angle.value + wobble.value }]);
  // sand amounts: "a" sits in the local bottom bulb at the start; after the flip it drains to the local top
  const sandA = useDerivedValue(() => 1 - run.value);
  const sandB = useDerivedValue(() => run.value);
  // local bottom bulb: gravity side depends on whether the glass is upright
  const sandAPath = useDerivedValue(() => {
    const upright = Math.cos(angle.value) > 0;
    const h = sandA.value * (BULB - 14) * 0.85;
    // upright: sand rests at the far end (y = BULB); upside down: it rests at the neck (y = 0)
    return upright ? `M -60 ${BULB - h} L 60 ${BULB - h} L 60 ${BULB + 2} L -60 ${BULB + 2} Z` : `M -60 0 L 60 0 L 60 ${h + 8} L -60 ${h + 8} Z`;
  });
  const sandBPath = useDerivedValue(() => {
    const h = sandB.value * (BULB - 14) * 0.85;
    // local top bulb is on screen bottom once flipped: sand piles at its far end (y = −BULB)
    return `M -60 ${-BULB - 2} L 60 ${-BULB - 2} L 60 ${-BULB + h} L -60 ${-BULB + h} Z`;
  });
  const streamO = useDerivedValue(() => (flowing.value && run.value > 0 && run.value < 1 && Math.abs(Math.abs(angle.value) - Math.PI) < 0.1 ? 1 : 0));
  const streamPath = useDerivedValue(() => {
    const j = Math.sin(clock.value * 30) * 0.6;
    return `M ${j - 1.5} 0 L ${-j + 1.5} 0 L 1.2 ${-BULB + 4 + sandB.value * (BULB - 14) * 0.85} L -1.2 ${-BULB + 4 + sandB.value * (BULB - 14) * 0.85} Z`;
  });
  const glowO = useDerivedValue(() => 0.12 + run.value * 0.35 + Math.sin(clock.value * 1.5) * 0.04 * amp);

  return (
    <SceneView
      scene={scene}
      gesture={gesture}
      label="A brass-framed hourglass on a workbench. All of its sand has already settled in the bottom bulb."
    >
      <TealSky />
      <Rect x={-400} y={420} width={1200} height={400} color="#163A41" />
      <Path path={ellipse(C.x, 430, 110, 14)} color="rgba(0,0,0,0.35)" />
      {/* gears on the wall: this is the machine chapter */}
      {[
        [56, 110, 30],
        [300, 150, 22],
        [320, 92, 14],
      ].map(([x, y, r], i) => (
        <Group key={i} transform={[{ translateX: x }, { translateY: y }]} opacity={0.18}>
          <Circle cx={0} cy={0} r={r} color={teal.glow} style="stroke" strokeWidth={6} />
          <Circle cx={0} cy={0} r={r * 0.3} color={teal.glow} />
        </Group>
      ))}
      <Circle cx={C.x} cy={C.y} r={130} color={colors.gold} opacity={glowO}>
        <BlurMask blur={40} style="normal" />
      </Circle>
      <Group transform={T}>
        {/* glass */}
        <Path path={glass} color="rgba(200,240,244,0.12)" />
        <Group clip={glass}>
          <Path path={sandAPath} color="#E8C27A" />
          <Path path={sandBPath} color="#E8C27A" />
          <Group opacity={streamO}>
            <Path path={streamPath} color="#E8C27A" />
          </Group>
        </Group>
        <Path path={glass} color="rgba(220,250,252,0.55)" style="stroke" strokeWidth={1.6} />
        <Path path="M -40 -84 Q -36 -50 -14 -30" color="rgba(255,255,255,0.35)" style="stroke" strokeWidth={3} strokeCap="round" />
        {/* frame */}
        <Shape path={roundRect(-74, -BULB - 16, 148, 16, 5)} color="#9C7440" rimOpacity={0.6} />
        <Shape path={roundRect(-74, BULB, 148, 16, 5)} color="#9C7440" rimOpacity={0.6} />
        {[-64, 64].map((x) => (
          <Shape key={x} path={roundRect(x - 4, -BULB - 4, 8, BULB * 2 + 8, 3)} color="#7E5A2E" rimOpacity={0.5} />
        ))}
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level24: LevelDef = {
  id: 24,
  chapter: 3,
  title: { en: 'Hourglass', hi: 'रेत घड़ी' },
  prompt: { en: 'Let the sand run.', hi: 'रेत को बहने दो।' },
  hints: [
    'All the sand is already at the bottom. Where would it have to be?',
    'Turn it over. The whole thing, phone included.',
    'Turn your phone upside down; the hourglass flips and the sand runs. Touch only: put two fingers on the scene and twist the hourglass halfway round.',
  ],
  answer: 'Turn the phone upside down (or two-finger rotate the hourglass 180°).',
  capabilities: ['accelerometer', 'multitouch', 'touch'],
  wrongLines: ['Tapping the glass won’t hurry the sand.', 'It’s heavier than it looks. Try two hands… or two fingers.', 'Sand only runs downhill.', 'Time is stuck. Unstick it.'],
  idle: 'The hourglass glows softly on the workbench while faint gears turn on the wall behind it.',
  flourish: 'The hourglass turns over, a thin stream of sand pours through the neck, and gold sparks rise as the last grain lands.',
  Content: Hourglass,
};
