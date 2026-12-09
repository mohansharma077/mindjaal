import { BlurMask, Circle, Group, Path, Rect } from '@shopify/react-native-skia';
import React, { useEffect } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock, windowToScene } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { deviceState } from '../../services/device';
import { colors } from '../../theme';
import { ellipse, roundRect, Shape } from '../art';
import { inRect, teal, TealSky, useDeviceEvent } from './common';

/** Where a dragged battery must be dropped (the robot's body). */
export const ROBOT = { x: 120, y: 200, w: 120, h: 230 };
const SOCKET = { x: 306, y: 360 };

function SleepyRobot({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const cable = useSharedValue(0); // charger cable plugged in
  const charge = useSharedValue(0.04);
  const awake = useSharedValue(0);
  const nudge = useSharedValue(0);
  const drag = useSharedValue({ x: 0, y: 0, on: 0 });
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0.3 : 1;

  const powerUp = (viaCable: boolean) => {
    if (done.get()) return;
    done.set(true);
    if (viaCable) cable.set(withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
    host.audio.play('pluck', { volume: 0.5, rate: 1.6 });
    charge.set(withTiming(1, { duration: 1600 }));
    awake.set(withSequence(withTiming(0, { duration: 900 }), withSpring(1, { stiffness: 120, damping: 8 })));
    setTimeout(() => {
      host.audio.play('chime', { volume: 0.5 });
      host.haptics.click();
      burst.burst(180, 230, { count: 34, speed: 130, life: 1.2 });
    }, 1500);
    setTimeout(() => host.onSolved(), 2900);
  };

  useDeviceEvent(host, 'powerConnected', ({ connected }) => {
    if (connected) powerUp(true);
  });

  useEffect(() => {
    deviceState.charging().then((c) => {
      if (c) host.whisper('Already charging? Unplug and plug back in; he needs to feel the spark.');
    });
  }, [host]);

  // touch only: pull the battery icon out of the top bar into the robot
  useEffect(
    () =>
      host.gameUi.on('drag', (e) => {
        if (e.element !== 'status' || done.get()) return;
        const p = windowToScene(scene, e.x, e.y);
        if (e.phase === 'end') {
          drag.set({ ...drag.get(), on: 0 });
          if (inRect(p.x, p.y, ROBOT, 10)) powerUp(false);
          else host.onWrong(undefined, 'Batteries go in robots, not on the floor.');
        } else drag.set({ x: p.x, y: p.y, on: 1 });
        return true;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [host, scene],
  );
  useEffect(
    () =>
      host.gameUi.on('press', (e) => {
        if (e.element !== 'status') return;
        host.whisper('A full-looking battery up there…');
        return true;
      }),
    [host],
  );

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (inRect(p.x, p.y, ROBOT, 6)) {
      nudge.value = withSequence(withTiming(1, { duration: 120 }), withSpring(0, { stiffness: 160, damping: 7 }));
      scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'Zzz… battery at 1%.');
    } else if (Math.hypot(p.x - SOCKET.x, p.y - SOCKET.y) < 30) {
      scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'The socket is right there. The cable isn’t.');
    }
  });

  const slump = useDerivedValue(() => (1 - awake.value) * (0.22 + Math.sin(clock.value * 1.2) * 0.02 * amp) + nudge.value * 0.08);
  const headT = useDerivedValue(() => [{ translateX: 180 }, { translateY: 222 + (1 - awake.value) * 14 }, { rotate: slump.value }]);
  const bodyT = useDerivedValue(() => [{ translateY: (1 - awake.value) * 8 }]);
  const armL = useDerivedValue(() => {
    const a = awake.value;
    const wave = a > 0.9 ? Math.sin(clock.value * 8) * 0.4 : 0;
    const ex = 118 - a * 10;
    const ey = 360 - a * 110 + wave * 30;
    return `M 132 290 Q 116 ${330 - a * 60} ${ex} ${ey}`;
  });
  const armR = useDerivedValue(() => `M 228 290 Q 244 ${330 - awake.value * 20} 238 ${360 - awake.value * 30}`);
  const eyeO = useDerivedValue(() => 0.1 + awake.value * 0.9);
  const eyeH = useDerivedValue(() => 2 + awake.value * 10);
  const leftEye = useDerivedValue(() => roundRect(-22, -6 - eyeH.value / 2, 14, eyeH.value, 3));
  const rightEye = useDerivedValue(() => roundRect(8, -6 - eyeH.value / 2, 14, eyeH.value, 3));
  const gaugeW = useDerivedValue(() => 52 * charge.value);
  const gaugeColor = useDerivedValue(() => (charge.value < 0.2 ? (Math.sin(clock.value * 6) > 0 ? '#E0524F' : '#7A2E2C') : charge.value < 0.6 ? colors.gold : '#5BD38A'));
  const cablePath = useDerivedValue(() => {
    const k = cable.value;
    const ex = SOCKET.x + (220 - SOCKET.x) * k;
    const ey = SOCKET.y + (330 - SOCKET.y) * k;
    return `M ${SOCKET.x} ${SOCKET.y} C ${SOCKET.x} ${SOCKET.y + 70} ${ex + 20} ${ey + 60} ${ex} ${ey}`;
  });
  const cableO = useDerivedValue(() => (cable.value > 0 ? 1 : 0));
  const zzO = useDerivedValue(() => (1 - awake.value) * (0.5 + 0.5 * Math.sin(clock.value * 1.5)));
  const ghostT = useDerivedValue(() => [{ translateX: drag.value.x }, { translateY: drag.value.y }]);
  const ghostO = useDerivedValue(() => drag.value.on);
  const zoneO = useDerivedValue(() => drag.value.on * (0.18 + 0.1 * Math.sin(clock.value * 6)));

  return (
    <SceneView
      scene={scene}
      gesture={tap}
      label="A small robot slumps asleep on a workshop stool. The battery gauge on its chest is almost empty and blinking red. A wall socket sits to the right. The top bar shows a battery icon."
    >
      <TealSky />
      <Rect x={-400} y={440} width={1200} height={400} color="#122F36" />
      <Path path={ellipse(180, 446, 110, 12)} color="rgba(0,0,0,0.35)" />
      {/* socket */}
      <Shape path={roundRect(SOCKET.x - 18, SOCKET.y - 24, 36, 48, 6)} color="#D7E4E6" rimOpacity={0.3} />
      <Rect x={SOCKET.x - 7} y={SOCKET.y - 10} width={4} height={10} color="#38464A" />
      <Rect x={SOCKET.x + 3} y={SOCKET.y - 10} width={4} height={10} color="#38464A" />
      <Group opacity={cableO}>
        <Path path={cablePath} color="#1E1E24" style="stroke" strokeWidth={6} strokeCap="round" />
      </Group>
      {/* stool */}
      <Shape path={roundRect(130, 400, 100, 12, 4)} color="#6B4A35" rimOpacity={0.4} />
      <Path path="M 142 412 L 136 446 M 218 412 L 224 446" color="#6B4A35" style="stroke" strokeWidth={6} strokeCap="round" />
      {/* robot */}
      <Rect x={ROBOT.x - 6} y={ROBOT.y - 6} width={ROBOT.w + 12} height={ROBOT.h + 12} color={teal.glow} opacity={zoneO} />
      <Group transform={bodyT}>
        <Path path={armL} color={teal.metalHi} style="stroke" strokeWidth={12} strokeCap="round" />
        <Path path={armR} color={teal.metalHi} style="stroke" strokeWidth={12} strokeCap="round" />
        <Shape path={roundRect(130, 260, 100, 140, 18)} color={teal.metal} rimOpacity={0.5} />
        {/* chest gauge */}
        <Shape path={roundRect(150, 300, 60, 26, 5)} color="#0B1C21" rimOpacity={0.3} />
        <Rect x={154} y={304} width={gaugeW} height={18} color={gaugeColor} />
        <Rect x={210} y={308} width={5} height={10} color="#0B1C21" />
        <Circle cx={180} cy={360} r={9} color="#4A6B74" />
        <Path path="M 176 355 L 182 360 L 176 365" color={teal.paper} style="stroke" strokeWidth={1.5} opacity={eyeO} />
      </Group>
      <Group transform={headT}>
        <Path path="M 0 -44 L 0 -60" color={teal.metalHi} style="stroke" strokeWidth={3} />
        <Circle cx={0} cy={-62} r={5} color={colors.gold} opacity={eyeO} />
        <Shape path={roundRect(-40, -44, 80, 64, 16)} color={teal.metalHi} rimOpacity={0.5} />
        <Shape path={roundRect(-32, -30, 64, 40, 10)} color="#0B1C21" rimOpacity={0.2} />
        <Group opacity={eyeO}>
          <Path path={leftEye} color={teal.glow}>
            <BlurMask blur={1.5} style="solid" />
          </Path>
          <Path path={rightEye} color={teal.glow}>
            <BlurMask blur={1.5} style="solid" />
          </Path>
        </Group>
      </Group>
      <Group opacity={zzO}>
        <Path path="M 226 170 L 238 170 L 226 182 L 238 182 M 244 150 L 252 150 L 244 158 L 252 158" color={teal.paper} style="stroke" strokeWidth={2} strokeJoin="round" />
      </Group>
      {/* the battery pulled out of the top bar */}
      <Group transform={ghostT} opacity={ghostO}>
        <Circle cx={0} cy={0} r={28} color="#5BD38A" opacity={0.25}>
          <BlurMask blur={10} style="normal" />
        </Circle>
        <Shape path={roundRect(-18, -10, 32, 20, 4)} color="#2A3A3E" rimOpacity={0.6} />
        <Rect x={-15} y={-7} width={26} height={14} color="#5BD38A" />
        <Rect x={14} y={-4} width={5} height={8} color="#2A3A3E" />
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level29: LevelDef = {
  id: 29,
  chapter: 3,
  title: { en: 'Sleepy Robot', hi: 'नींद में रोबोट' },
  prompt: { en: 'The robot needs power.', hi: 'रोबोट को बिजली चाहिए।' },
  statusIcon: 'battery',
  hints: [
    'He’s not tired. He’s flat. Where does your phone get its power?',
    'Plug something in. Or look for a full battery somewhere on this screen.',
    'Plug your phone into a charger; the robot charges up and wakes. Touch only: drag the battery icon from the top bar onto the robot.',
  ],
  answer: 'Plug the phone into a charger (or drag the top-bar battery icon into the robot).',
  capabilities: ['charger', 'gameUi', 'drag', 'touch'],
  wrongLines: ['Zzz… battery at 1%.', 'The socket is right there. The cable isn’t.', 'Batteries go in robots, not on the floor.', 'Beep… boop… snore.'],
  idle: 'The robot slumps and gently rocks as it snores, little Zs floating up, its chest gauge blinking red.',
  flourish: 'A cable snakes in (or the battery clicks home), the gauge fills green, the robot sits up, eyes light, and it waves hello.',
  Content: SleepyRobot,
};
