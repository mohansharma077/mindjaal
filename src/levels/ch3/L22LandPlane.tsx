import { BlurMask, Circle, Group, Path, Rect } from '@shopify/react-native-skia';
import React, { useEffect } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock, windowToScene } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { deviceState } from '../../services/device';
import { colors } from '../../theme';
import { roundRect, Shape, Stars } from '../art';
import { inRect, teal, TealSky, useDeviceEvent } from './common';

/** The runway's drop zone (scene space). */
export const RUNWAY = { x: 30, y: 418, w: 300, h: 70 };
const LOOP = { cx: 180, cy: 190, rx: 120, ry: 46 };
const TOUCHDOWN = { x: 92, y: 446 };
const STOP = { x: 250, y: 448 };

/** Where the circling plane is at time t (holding pattern). */
export function holdingPoint(t: number) {
  'worklet';
  const a = t * 0.9;
  return { x: LOOP.cx + Math.cos(a) * LOOP.rx, y: LOOP.cy + Math.sin(a) * LOOP.ry, heading: Math.sin(a) > 0 ? -1 : 1 };
}

function LandPlane({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const land = useSharedValue(0); // 0 circling … 1 stopped on the runway
  const from = useSharedValue({ x: 0, y: 0 });
  const drag = useSharedValue({ x: 0, y: 0, on: 0 });
  const iconBack = useSharedValue(0);
  const done = useSharedValue(false);

  const landNow = () => {
    if (done.get()) return;
    done.set(true);
    const p = holdingPoint(clock.get());
    from.set({ x: p.x, y: p.y });
    host.audio.play('whoosh', { volume: 0.5, rate: 0.7 });
    land.set(withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.cubic) }));
    setTimeout(() => {
      host.audio.play('thud', { volume: 0.4, rate: 1.4 });
      burst.burst(TOUCHDOWN.x + 20, TOUCHDOWN.y + 8, { count: 14, speed: 60, angle: Math.PI, spread: 1.2, life: 0.6, gravity: 60 });
    }, 1700);
    setTimeout(() => {
      host.audio.play('chime', { volume: 0.5 });
      host.haptics.click();
      burst.burst(STOP.x, STOP.y - 20, { count: 30, speed: 120, life: 1.1 });
    }, 2900);
    setTimeout(() => host.onSolved(), 4200);
  };

  useDeviceEvent(host, 'airplaneMode', ({ on }) => {
    if (on) landNow();
  });

  useEffect(() => {
    deviceState.airplane().then((on) => {
      if (on) host.whisper('Airplane mode is already on? Switch it off and on again; the pilot needs to hear it.');
    });
  }, [host]);

  // touch only: pull the airplane-mode icon out of the top bar onto the runway
  useEffect(
    () =>
      host.gameUi.on('drag', (e) => {
        if (e.element !== 'status' || done.get()) return;
        const p = windowToScene(scene, e.x, e.y);
        if (e.phase === 'end') {
          if (inRect(p.x, p.y, RUNWAY, 16)) {
            drag.set({ x: p.x, y: p.y, on: 0 });
            landNow();
          } else {
            drag.set({ ...drag.get(), on: 0 });
            iconBack.set(0);
            iconBack.set(withSpring(1));
            host.onWrong(undefined, 'That’s sky, not a runway.');
          }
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
        host.whisper('A tiny plane up here… could it go somewhere?');
        return true;
      }),
    [host],
  );

  const planePos = useDerivedValue(() => {
    const k = land.value;
    if (k === 0) return holdingPoint(clock.value);
    const f = from.value;
    if (k < 0.62) {
      // descend along a curve to the touchdown point
      const u = k / 0.62;
      const cx = (f.x + TOUCHDOWN.x) / 2 - 80;
      const cy = Math.max(f.y, TOUCHDOWN.y) - 20;
      const x = (1 - u) * (1 - u) * f.x + 2 * (1 - u) * u * cx + u * u * TOUCHDOWN.x;
      const y = (1 - u) * (1 - u) * f.y + 2 * (1 - u) * u * cy + u * u * TOUCHDOWN.y;
      return { x, y, heading: 1 };
    }
    const u = (k - 0.62) / 0.38;
    const e = 1 - (1 - u) * (1 - u);
    return { x: TOUCHDOWN.x + (STOP.x - TOUCHDOWN.x) * e, y: TOUCHDOWN.y + (STOP.y - TOUCHDOWN.y) * e, heading: 1 };
  });
  const planeT = useDerivedValue(() => {
    const p = planePos.value;
    const sc = 0.75 + 0.25 * Math.min(1, land.value * 1.6) + (land.value === 0 ? (p.y - LOOP.cy) / 400 : 0);
    const bank = land.value === 0 ? Math.cos(clock.value * 0.9) * 0.12 : land.value < 0.62 ? 0.12 : 0;
    return [{ translateX: p.x }, { translateY: p.y }, { scaleX: p.heading * sc }, { scaleY: sc }, { rotate: bank }];
  });
  const shadowO = useDerivedValue(() => Math.min(1, land.value * 2) * 0.4);
  const shadowX = useDerivedValue(() => planePos.value.x);
  const lightsO = useDerivedValue(() => (land.value > 0 ? 0.9 : 0.35 + 0.35 * Math.sin(clock.value * 4)));
  const ghostT = useDerivedValue(() => [{ translateX: drag.value.x }, { translateY: drag.value.y }]);
  const ghostO = useDerivedValue(() => drag.value.on);
  const zoneO = useDerivedValue(() => drag.value.on * (0.25 + 0.15 * Math.sin(clock.value * 6)));

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    const q = planePos.value;
    if (dist(p.x, p.y, q.x, q.y) < 44) scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'The pilot is waiting for clearance.');
    else if (inRect(p.x, p.y, RUNWAY)) scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'The runway is clear. The pilot isn’t.');
    else if (inRect(p.x, p.y, { x: 286, y: 300, w: 50, h: 120 })) scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'The tower says: “Please switch your devices to airplane mode.”');
  });

  return (
    <SceneView
      scene={scene}
      gesture={tap}
      label="A small plane circles in a holding pattern above a lit runway at night. A control tower stands at the right. The top bar shows a tiny airplane icon."
    >
      <TealSky />
      <Stars clock={clock} opacity={0.8} count={34} />
      {/* holding pattern trace */}
      <Path
        path={`M ${LOOP.cx - LOOP.rx} ${LOOP.cy} A ${LOOP.rx} ${LOOP.ry} 0 1 0 ${LOOP.cx + LOOP.rx} ${LOOP.cy} A ${LOOP.rx} ${LOOP.ry} 0 1 0 ${LOOP.cx - LOOP.rx} ${LOOP.cy}`}
        color="rgba(78,216,224,0.14)"
        style="stroke"
        strokeWidth={1}
      />
      {/* ground, runway, tower */}
      <Rect x={-400} y={400} width={1200} height={400} color="#0C2329" />
      <Path path={`M ${RUNWAY.x} ${RUNWAY.y + RUNWAY.h} L ${RUNWAY.x + 40} ${RUNWAY.y} L ${RUNWAY.x + RUNWAY.w - 40} ${RUNWAY.y} L ${RUNWAY.x + RUNWAY.w} ${RUNWAY.y + RUNWAY.h} Z`} color="#1F3B42" />
      {Array.from({ length: 7 }, (_, i) => (
        <Rect key={i} x={RUNWAY.x + 34 + i * 38} y={RUNWAY.y + 33} width={20} height={4} color={teal.paper} opacity={0.5} />
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <Group key={i} opacity={lightsO}>
          <Circle cx={RUNWAY.x + 40 + i * 27.5} cy={RUNWAY.y - 2} r={2.6} color={colors.gold} />
          <Circle cx={RUNWAY.x + 4 + i * 36.5} cy={RUNWAY.y + RUNWAY.h + 2} r={3} color={colors.gold} />
        </Group>
      ))}
      <Path path={`M ${RUNWAY.x + 40} ${RUNWAY.y} L ${RUNWAY.x + RUNWAY.w - 40} ${RUNWAY.y} L ${RUNWAY.x + RUNWAY.w} ${RUNWAY.y + RUNWAY.h} L ${RUNWAY.x} ${RUNWAY.y + RUNWAY.h} Z`} color={teal.glow} opacity={zoneO} />
      <Shape path={roundRect(300, 310, 18, 96, 3)} color={teal.metal} rimOpacity={0.4} />
      <Shape path={roundRect(288, 290, 42, 26, 5)} color={teal.panel} rimOpacity={0.5} />
      <Rect x={293} y={296} width={32} height={10} color={teal.glow} opacity={0.6} />
      {/* plane shadow on the ground */}
      <Circle cx={shadowX} cy={STOP.y + 14} r={16} color="#000" opacity={shadowO}>
        <BlurMask blur={6} style="normal" />
      </Circle>
      {/* the plane (side view, faces right when heading = 1) */}
      <Group transform={planeT}>
        <Shape path="M -30 -4 C -30 -10 -22 -11 -12 -11 L 20 -11 C 30 -11 36 -6 36 -2 C 36 2 30 4 20 4 L -24 4 C -28 4 -30 0 -30 -4 Z" color="#E7F2F4" rimOpacity={0.6} />
        <Path path="M -26 -10 L -32 -26 L -22 -26 L -14 -11 Z" color={teal.soft} />
        <Path path="M -4 -3 L -14 14 L -4 14 L 10 -3 Z" color="#BFD3D8" />
        {[0, 8, 16].map((x) => (
          <Circle key={x} cx={x} cy={-5} r={2.2} color={teal.deep} />
        ))}
        <Circle cx={34} cy={-3} r={2} color={colors.gold} opacity={lightsO} />
      </Group>
      {/* the icon pulled out of the top bar */}
      <Group transform={ghostT} opacity={ghostO}>
        <Circle cx={0} cy={0} r={26} color={teal.glow} opacity={0.25}>
          <BlurMask blur={10} style="normal" />
        </Circle>
        <Path
          path="M 0 -16 C 2 -16 2.6 -13 2.6 -9 L 2.6 -2 L 16 6 L 16 9 L 2.6 5 L 2.3 12 L 6 15 L 6 17 L 0 15.5 L -6 17 L -6 15 L -2.3 12 L -2.6 5 L -16 9 L -16 6 L -2.6 -2 L -2.6 -9 C -2.6 -13 -2 -16 0 -16 Z"
          color={teal.paper}
        />
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level22: LevelDef = {
  id: 22,
  chapter: 3,
  title: { en: 'Land the Plane', hi: 'विमान उतारो' },
  prompt: { en: 'Land the plane.', hi: 'विमान को उतारो।' },
  statusIcon: 'plane',
  hints: [
    'The pilot is waiting for one particular mode before landing.',
    'Phones have a mode named after planes. Or look closely at the top bar.',
    'Turn on airplane mode in your phone’s quick settings; the plane lands. Touch only: drag the little airplane icon from the top bar down onto the runway.',
  ],
  answer: 'Turn airplane mode on (or drag the top-bar airplane icon onto the runway).',
  capabilities: ['airplaneMode', 'gameUi', 'drag', 'touch'],
  wrongLines: ['The pilot is waiting for clearance.', 'The runway is clear. The pilot isn’t.', 'That’s sky, not a runway.', 'Round and round she goes.'],
  idle: 'The plane loops a slow holding pattern, banking gently; the runway lights pulse.',
  flourish: 'The plane curves down, touches the runway with a puff of dust, rolls to a stop and the lights shine steady gold.',
  Content: LandPlane,
};
