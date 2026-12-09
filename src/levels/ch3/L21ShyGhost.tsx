import { BlurMask, Circle, Group, Path, Rect } from '@shopify/react-native-skia';
import React, { useRef } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneBox, SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { colors } from '../../theme';
import { ellipse, roundRect, Shape } from '../art';
import { inRect, SceneText, teal, TealSky, useDeviceEvent } from './common';

const CLOSET = { x: 104, y: 150, w: 152, h: 280 };
/** Seconds the scene must stay covered ("eyes closed"). */
export const COVER_SECONDS = 3;
/** Fingers that count as a palm over the scene. */
export const PALM_TOUCHES = 3;

function ShyGhost({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const touches = useSharedValue(0);
  const cover = useSharedValue(0); // 0..1 progress of the palm cover
  const out = useSharedValue(0); // ghost escaped
  const rattle = useSharedValue(0);
  const done = useSharedValue(false);
  const away = useRef(false);
  const amp = host.reducedMotion ? 0 : 1;

  const escape = () => {
    if (done.get()) return;
    done.set(true);
    out.set(withSpring(1, { stiffness: 60, damping: 10 }));
    host.audio.play('whoosh', { volume: 0.5, rate: 1.3 });
    setTimeout(() => {
      host.audio.play('chime', { volume: 0.5 });
      host.haptics.click();
      burst.burst(270, 250, { count: 30, speed: 110, life: 1.1 });
    }, 500);
    setTimeout(() => host.onSolved(), 1900);
  };

  // Leaving the app is "not watching": the ghost slips out while you're gone.
  useDeviceEvent(host, 'background', () => {
    away.current = true;
  });
  useDeviceEvent(host, 'foreground', () => {
    if (away.current) escape();
    away.current = false;
  });

  useFrameCallback((f) => {
    if (done.value || host.frozen.value) return;
    const dt = Math.min(50, f.timeSincePreviousFrame ?? 16) / 1000;
    if (touches.value >= PALM_TOUCHES) {
      cover.value = Math.min(1, cover.value + dt / COVER_SECONDS);
      if (cover.value >= 1) scheduleOnRN(escape);
    } else if (cover.value > 0) {
      cover.value = Math.max(0, cover.value - dt * 1.5);
    }
  });

  const wrong = (x: number, y: number, msg?: string) => host.onWrong({ x, y }, msg);
  const peek = () => {
    host.audio.play('pluck', { volume: 0.3, rate: 0.7 });
  };

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value || touches.value >= 2) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (inRect(p.x, p.y, { x: CLOSET.x + 40, y: 230, w: 72, h: 50 })) {
      scheduleOnRN(wrong, e.x, e.y, 'Boo? He’s more scared of you.');
    } else if (inRect(p.x, p.y, CLOSET, 6)) {
      rattle.value = withTiming(rattle.value + 1, { duration: 360 });
      scheduleOnRN(wrong, e.x, e.y, 'He’s holding the doors shut from inside.');
    } else scheduleOnRN(peek);
  });

  // Counts fingers on the scene: a palm (3+ touches) closes "your eyes".
  const palm = Gesture.Manual()
    .onTouchesDown((e) => {
      touches.set(e.numberOfTouches);
    })
    .onTouchesMove((e) => {
      touches.set(e.numberOfTouches);
    })
    .onTouchesUp((e, m) => {
      touches.set(Math.max(0, e.numberOfTouches - e.changedTouches.length));
      if (touches.value === 0) m.end();
    })
    .onTouchesCancelled((_e, m) => {
      touches.set(0);
      m.end();
    });

  const gesture = Gesture.Simultaneous(tap, palm);

  // door rattle and the peeking eyes
  const doorT = useDerivedValue(() => {
    const r = rattle.value % 1;
    return [{ translateX: Math.sin(r * Math.PI * 6) * 3 * (1 - r) }];
  });
  const leftDoor = useDerivedValue(() => [{ translateX: CLOSET.x }, { scaleX: 1 - out.value * 0.75 }, { translateX: -CLOSET.x }]);
  const rightDoor = useDerivedValue(() => [{ translateX: CLOSET.x + CLOSET.w }, { scaleX: 1 - out.value * 0.75 }, { translateX: -(CLOSET.x + CLOSET.w) }]);
  const blink = useDerivedValue(() => {
    const c = clock.value % 3.2;
    return c < 0.14 ? 0.15 : 1;
  });
  const eyesX = useDerivedValue(() => 180 + Math.sin(clock.value * 0.7) * 3 * amp);
  const eyesO = useDerivedValue(() => (1 - out.value) * (0.85 + 0.15 * Math.sin(clock.value * 2)));
  const eyesPath = useDerivedValue(() => {
    const x = eyesX.value;
    const ry = 6 * blink.value;
    return `${ellipse(x - 6, 252, 3.6, ry)} ${ellipse(x + 6, 252, 3.6, ry)}`;
  });
  const ghostX = useDerivedValue(() => 180 + out.value * 92);
  const ghostY = useDerivedValue(() => 250 - out.value * 40 + Math.sin(clock.value * 2.2) * 6 * amp);
  const ghostT = useDerivedValue(() => [{ translateX: ghostX.value }, { translateY: ghostY.value }, { scale: 0.4 + out.value * 0.6 }]);
  const ghostO = useDerivedValue(() => out.value);
  const shadeO = useDerivedValue(() => cover.value * 0.85);
  const booX = useDerivedValue(() => ghostX.value + 10);
  const booY = useDerivedValue(() => ghostY.value - 92);

  return (
    <SceneView
      scene={scene}
      gesture={gesture}
      label="A tall wooden closet in a teal-lit bedroom. Two shy glowing eyes peek through the gap between its doors."
      overlay={
        <SceneBox scene={scene} x={booX} y={booY} w={110} h={40} opacity={ghostO}>
          <SceneText size={26} color={teal.paper}>
            Boo!
          </SceneText>
        </SceneBox>
      }
    >
      <TealSky />
      {/* wallpaper stripes and floor */}
      {Array.from({ length: 9 }, (_, i) => (
        <Rect key={i} x={i * 44 - 10} y={0} width={14} height={440} color="rgba(78,216,224,0.04)" />
      ))}
      <Rect x={-400} y={430} width={1200} height={400} color="#0E2A31" />
      <Path path={ellipse(180, 436, 120, 14)} color="rgba(0,0,0,0.35)" />
      {/* window with moon */}
      <Shape path={roundRect(20, 70, 64, 84, 6)} color="#123A44" rimOpacity={0.35} />
      <Circle cx={60} cy={98} r={11} color="#E9F6F2" opacity={0.8} />
      <Path path="M 52 70 L 52 154 M 20 112 L 84 112" color="#0B2530" style="stroke" strokeWidth={4} />
      {/* closet body */}
      <Group transform={doorT}>
        <Shape path={roundRect(CLOSET.x - 8, CLOSET.y - 16, CLOSET.w + 16, 22, 6)} color="#6A4B3A" rimOpacity={0.45} />
        <Shape path={roundRect(CLOSET.x, CLOSET.y, CLOSET.w, CLOSET.h, 6)} color="#3D2A22" rimOpacity={0.35} />
        {/* dark interior */}
        <Path path={roundRect(CLOSET.x + 6, CLOSET.y + 6, CLOSET.w - 12, CLOSET.h - 12, 4)} color="#0A1418" />
        {/* the ghost hiding inside: only its eyes show */}
        <Path path={eyesPath} color={teal.glow} opacity={eyesO}>
          <BlurMask blur={1.5} style="solid" />
        </Path>
        <Group transform={leftDoor}>
          <Shape path={roundRect(CLOSET.x, CLOSET.y, CLOSET.w / 2 - 10, CLOSET.h, 5)} color="#7A5643" rimOpacity={0.5} />
          <Path path={roundRect(CLOSET.x + 12, CLOSET.y + 20, CLOSET.w / 2 - 34, 110, 4)} color="rgba(0,0,0,0.18)" />
          <Path path={roundRect(CLOSET.x + 12, CLOSET.y + 148, CLOSET.w / 2 - 34, 110, 4)} color="rgba(0,0,0,0.18)" />
          <Circle cx={CLOSET.x + CLOSET.w / 2 - 20} cy={CLOSET.y + 140} r={4} color={colors.gold} />
        </Group>
        <Group transform={rightDoor}>
          <Shape path={roundRect(CLOSET.x + CLOSET.w / 2 + 10, CLOSET.y, CLOSET.w / 2 - 10, CLOSET.h, 5)} color="#7A5643" rimOpacity={0.5} />
          <Path path={roundRect(CLOSET.x + CLOSET.w / 2 + 22, CLOSET.y + 20, CLOSET.w / 2 - 34, 110, 4)} color="rgba(0,0,0,0.18)" />
          <Path path={roundRect(CLOSET.x + CLOSET.w / 2 + 22, CLOSET.y + 148, CLOSET.w / 2 - 34, 110, 4)} color="rgba(0,0,0,0.18)" />
          <Circle cx={CLOSET.x + CLOSET.w / 2 + 20} cy={CLOSET.y + 140} r={4} color={colors.gold} />
        </Group>
      </Group>
      {/* the escaped ghost */}
      <Group transform={ghostT} opacity={ghostO}>
        <Circle cx={0} cy={0} r={60} color={teal.glow} opacity={0.18}>
          <BlurMask blur={20} style="normal" />
        </Circle>
        <Path
          path="M -34 30 L -34 -10 C -34 -50 34 -50 34 -10 L 34 30 L 23 22 L 12 32 L 0 22 L -12 32 L -23 22 Z"
          color="#EAFBFC"
        />
        <Circle cx={-11} cy={-12} r={4.5} color="#0B2530" />
        <Circle cx={11} cy={-12} r={4.5} color="#0B2530" />
        <Path path="M -6 2 Q 0 8 6 2" color="#0B2530" style="stroke" strokeWidth={2} strokeCap="round" />
        <Path path="M 30 -4 Q 46 -18 44 -34" color="#EAFBFC" style="stroke" strokeWidth={9} strokeCap="round" />
      </Group>
      <Path path={burst.path} color={teal.glow} />
      {/* "eyes closed": the palm dims the room */}
      <Rect x={-400} y={-400} width={1200} height={1400} color="#020608" opacity={shadeO} />
    </SceneView>
  );
}

export const level21: LevelDef = {
  id: 21,
  chapter: 3,
  title: { en: 'The Shy Ghost', hi: 'शर्मीला भूत' },
  prompt: { en: 'Get the ghost out of the closet.', hi: 'भूत को अलमारी से बाहर निकालो।' },
  hints: [
    'He’s shy. He won’t come out while anyone is watching.',
    'Stop watching. Really stop: leave the game for a moment, then come back.',
    'Go to your home screen or app switcher and return; the ghost escapes while you’re away. Touch only: cover the scene with your whole palm (three or more fingers) for 3 seconds, as if closing your eyes.',
  ],
  answer: 'Leave the app and come back (or cover the scene with your palm for 3 seconds).',
  capabilities: ['lifecycle', 'multitouch', 'touch'],
  wrongLines: ['He’s holding the doors shut from inside.', 'Boo? He’s more scared of you.', 'Knocking only makes him shyer.', 'He can feel you looking.'],
  idle: 'Two glowing eyes drift side to side in the gap between the closet doors and blink every few seconds.',
  flourish: 'The doors swing open, the ghost floats out waving and says “Boo!”, and teal sparkles drift up.',
  Content: ShyGhost,
};
