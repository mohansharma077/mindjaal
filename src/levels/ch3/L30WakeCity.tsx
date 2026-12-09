import { BlurMask, Circle, Group, LinearGradient, Path, Rect, Skia, vec } from '@shopify/react-native-skia';
import React, { useEffect, useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { hash, SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, dist } from '../../game/geometry';
import { volumeAtMax, volumeKeysAvailable } from '../../services/device';
import { colors } from '../../theme';
import { roundRect, Shape, Stars } from '../art';
import { teal, useDeviceEvent } from './common';

const TRACK_Y = 410;
const CAR_W = 104;
const CARS = 5; // engine + 4 carriages
export const TRAIN_LEN = CARS * CAR_W + (CARS - 1) * 6;
/** Nose of the engine while it waits, poking in from the left edge. */
const NOSE_WAIT = 64;
/** Nose when docked: the whole train sits in the wide view. */
const NOSE_DOCK = 470;
const BELL = { x: 180, y: 250 };
const ROPE_END = 336;
/** Pinch-out scale that counts as widening the scene. */
export const WIDEN_SCALE = 1.45;
/** Camera zoom when the scene is widened in portrait (landscape needs none). */
export const WIDE_ZOOM = 0.5;

/** Visible world x-range for a portrait scene zoomed out by `zoom` around the bell. */
export function visibleRange(zoom: number): [number, number] {
  const half = 180 / zoom;
  return [BELL.x - half, BELL.x + half];
}

/** City buildings (deterministic) spanning the wide view. */
function buildings() {
  const list: { x: number; w: number; h: number; wins: { x: number; y: number; k: number }[] }[] = [];
  let x = -340;
  let i = 0;
  while (x < 700) {
    const w = 46 + Math.floor(hash(i * 3.1) * 50);
    const h = 90 + Math.floor(hash(i * 7.7) * 170);
    const wins: { x: number; y: number; k: number }[] = [];
    for (let wy = 360 - h + 14; wy < 340; wy += 20) {
      for (let wx = x + 8; wx < x + w - 12; wx += 16) wins.push({ x: wx, y: wy, k: hash(wx * 0.37 + wy * 1.91) });
    }
    list.push({ x, w, h, wins });
    x += w + 4;
    i++;
  }
  return list;
}

function WakeCity({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  // the window's own shape decides: it follows rotation on devices and resizing on web
  const { width: winW, height: winH } = useWindowDimensions();
  const landscape = winW > winH;
  const zoom = useSharedValue(1); // camera zoom (portrait widening and live pinch)
  const landscapeSV = useSharedValue(landscape);
  const wide = useSharedValue(0); // the train fits
  const nose = useSharedValue(NOSE_WAIT);
  const arrived = useSharedValue(0);
  const rope = useSharedValue(0); // rope pull 0..1
  const swing = useSharedValue(0);
  const lights = useSharedValue(0);
  const done = useSharedValue(false);
  const pulling = useSharedValue(false);
  const amp = host.reducedMotion ? 0.3 : 1;

  const city = useMemo(() => buildings(), []);
  const cityPath = useMemo(() => {
    const b = Skia.PathBuilder.Make();
    city.forEach((c) => b.addRect({ x: c.x, y: 360 - c.h, width: c.w, height: c.h }));
    return b.detach();
  }, [city]);
  const windows = useMemo(() => city.flatMap((c) => c.wins), [city]);
  const litPath = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const L = lights.value;
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      if (w.k < L * 1.02) b.addRect({ x: w.x, y: w.y, width: 8, height: 10 });
    }
    return b.detach();
  });
  const darkPath = useMemo(() => {
    const b = Skia.PathBuilder.Make();
    windows.forEach((w) => b.addRect({ x: w.x, y: w.y, width: 8, height: 10 }));
    return b.detach();
  }, [windows]);

  const arrive = () => {
    host.audio.play('pluck', { volume: 0.5, rate: 0.5 });
    host.haptics.tick();
    setTimeout(() => {
      host.whisper('All aboard… but the city is still asleep.');
      if (volumeKeysAvailable && volumeAtMax) host.whisper('Volume already at max? Turn it down a notch, then press up.');
    }, 400);
  };
  const chug = () => host.audio.play('whoosh', { volume: 0.4, rate: 0.5 });
  const widen = () => {
    'worklet';
    if (wide.value) return;
    wide.value = 1;
    zoom.value = withTiming(landscapeSV.value ? 1 : WIDE_ZOOM, { duration: 700 });
    nose.value = withTiming(NOSE_DOCK, { duration: 3200, easing: Easing.inOut(Easing.cubic) }, (fin) => {
      if (fin) {
        arrived.value = 1;
        scheduleOnRN(arrive);
      }
    });
    scheduleOnRN(chug);
  };

  const ring = () => {
    if (done.get()) return;
    swing.set(withSequence(withTiming(1, { duration: 140 }), withSpring(0, { stiffness: 60, damping: 3 })));
    host.audio.play('chime', { volume: 0.6, rate: 0.8 });
    if (!arrived.get()) {
      host.onWrong(undefined, 'The bell rings for arrivals. Nothing has arrived.');
      return;
    }
    done.set(true);
    lights.set(withTiming(1, { duration: 2600, easing: Easing.in(Easing.quad) }));
    host.haptics.click();
    setTimeout(() => host.audio.play('chime', { volume: 0.5, rate: 1.2 }), 900);
    setTimeout(() => burst.burst(BELL.x, BELL.y, { count: 44, speed: 160, life: 1.4 }), 1800);
    setTimeout(() => host.onSolved(), 3400);
  };

  useDeviceEvent(host, 'orientation', ({ landscape: l }) => {
    if (l) widen();
  });
  useDeviceEvent(host, 'volumeUp', () => ring());

  // starting in landscape already counts
  useEffect(() => {
    if (landscape) widen();
  }, [landscape]); // eslint-disable-line react-hooks/exhaustive-deps

  // portrait widening zooms the camera out; a real landscape window already shows the width
  useEffect(() => {
    landscapeSV.set(landscape);
    zoom.set(withTiming(landscape ? 1 : wide.get() ? WIDE_ZOOM : 1, { duration: 500 }));
  }, [landscape, landscapeSV, wide, zoom]);

  const toWorld = (sx: number, sy: number) => {
    'worklet';
    const z = zoom.value;
    return { x: BELL.x + (sx - BELL.x) / z, y: 300 + (sy - 300) / z };
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      if (wide.value || landscapeSV.value) return;
      zoom.set(clamp(1 - (e.scale - 1) * 0.6, WIDE_ZOOM, 1));
    })
    .onEnd((e) => {
      if (wide.value) return;
      if (e.scale >= WIDEN_SCALE) widen();
      else zoom.set(withSpring(1));
    });

  const ropePan = Gesture.Pan()
    .maxPointers(1)
    .onBegin((e) => {
      const s = toScene(scene.frame.value, e.x, e.y);
      const p = toWorld(s.x, s.y);
      pulling.value = !done.value && Math.abs(p.x - (BELL.x + 26)) < 26 && p.y > BELL.y && p.y < ROPE_END + 30;
    })
    .onUpdate((e) => {
      if (!pulling.value) return;
      rope.value = clamp(e.translationY / scene.frame.value.s / zoom.value / 50, 0, 1);
    })
    .onEnd(() => {
      if (!pulling.value) return;
      if (rope.value > 0.7) scheduleOnRN(ring);
      rope.value = withSpring(0);
    })
    .onFinalize(() => {
      pulling.value = false;
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const s = toScene(scene.frame.value, e.x, e.y);
    const p = toWorld(s.x, s.y);
    if (!wide.value && p.y > TRACK_Y - 70 && p.y < TRACK_Y + 10 && p.x < NOSE_WAIT + 10) {
      scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'The train is longer than your screen. Much longer.');
    } else if (dist(p.x, p.y, BELL.x, BELL.y) < 34) {
      scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'Bells are rung, not poked.');
    } else if (p.y < 360 && p.y > 120) {
      scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'The city sleeps until the bell says so.');
    }
  });

  const gesture = Gesture.Simultaneous(pinch, Gesture.Exclusive(ropePan, tap));

  const cam = useDerivedValue(() => [{ translateX: BELL.x }, { translateY: 300 }, { scale: zoom.value }, { translateX: -BELL.x }, { translateY: -300 }]);
  const trainT = useDerivedValue(() => [{ translateX: nose.value - TRAIN_LEN }, { translateY: TRACK_Y + (arrived.value ? 0 : Math.sin(clock.value * 18) * 0.6 * amp) }]);
  const bellT = useDerivedValue(() => [{ translateX: BELL.x }, { translateY: BELL.y - 18 }, { rotate: Math.sin(clock.value * 20) * swing.value * 0.5 }]);
  const ropePath = useDerivedValue(() => `M ${BELL.x + 18} ${BELL.y - 4} Q ${BELL.x + 32} ${(BELL.y + ROPE_END) / 2} ${BELL.x + 26} ${ROPE_END + rope.value * 50}`);
  const handleY = useDerivedValue(() => ROPE_END + rope.value * 50);
  const handleT = useDerivedValue(() => [{ translateY: handleY.value - 9 }]);
  const ropeGlow = useDerivedValue(() => (arrived.value && !done.value ? 0.4 + 0.3 * Math.sin(clock.value * 4) : 0));
  const trainLit = useDerivedValue(() => 0.15 + lights.value * 0.85);
  const skyGlow = useDerivedValue(() => lights.value * 0.35);
  // smoke puffs drift back from the engine's chimney (train-local coordinates)
  const smokePath = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const chimney = TRAIN_LEN - CAR_W + 23;
    for (let k = 0; k < 4; k++) {
      const age = (clock.value * 0.8 + k * 0.25) % 1;
      b.addCircle(chimney - age * 60, -96 - age * 70, 6 + age * 14);
    }
    return b.detach();
  });

  const car = (i: number) => {
    const x = i * (CAR_W + 6);
    const engine = i === CARS - 1;
    return (
      <Group key={i}>
        <Shape path={roundRect(x, -62, CAR_W, 52, engine ? 12 : 8)} color={engine ? '#C0473E' : '#3E7C86'} rimOpacity={0.5} />
        {engine ? (
          <>
            <Shape path={roundRect(x + 10, -86, 26, 26, 4)} color="#2A2F38" rimOpacity={0.4} />
            <Path path={`M ${x + CAR_W} -40 L ${x + CAR_W + 14} -14 L ${x + CAR_W} -14 Z`} color="#2A2F38" />
            <Circle cx={x + CAR_W - 8} cy={-40} r={6} color={colors.gold} />
          </>
        ) : null}
        <Group opacity={trainLit}>
          {[0, 1, 2, 3].map((k) => (
            <Rect key={k} x={x + 10 + k * 23} y={-52} width={16} height={16} color={teal.warm} />
          ))}
        </Group>
        {[18, CAR_W - 18].map((wx) => (
          <Circle key={wx} cx={x + wx} cy={-6} r={9} color="#1D2228" />
        ))}
      </Group>
    );
  };

  return (
    <SceneView
      scene={scene}
      gesture={gesture}
      label="A sleeping city at night with every window dark. A station bell hangs from a post with a rope. At the far left, only the nose of a very long train fits on the screen; the rest is cut off."
    >
      {/* sky wide enough for a landscape window, beyond the 360-wide design frame */}
      <Rect x={-900} y={-400} width={2160} height={1400}>
        <LinearGradient start={vec(0, 0)} end={vec(0, 560)} colors={['#0B2530', '#134049']} />
      </Rect>
      <Group transform={cam}>
        <Stars clock={clock} opacity={0.9} count={50} area={{ x: -400, y: -60, w: 1160, h: 300 }} />
        <Circle cx={BELL.x} cy={240} r={420} color={colors.gold} opacity={skyGlow}>
          <BlurMask blur={120} style="normal" />
        </Circle>
        {/* city */}
        <Path path={cityPath} color="#0E222A" />
        <Path path={darkPath} color="#16323B" />
        <Path path={litPath} color={teal.warm} />
        {/* platform and track */}
        <Rect x={-700} y={TRACK_Y} width={2000} height={400} color="#0B1A1F" />
        <Rect x={-700} y={TRACK_Y + 2} width={2000} height={4} color="#5F7F89" />
        <Shape path={roundRect(60, TRACK_Y + 12, 420, 18, 4)} color="#2C4A52" rimOpacity={0.3} />
        {/* bell post */}
        <Shape path={roundRect(BELL.x - 5, BELL.y - 40, 10, TRACK_Y - BELL.y + 52, 3)} color={teal.metal} rimOpacity={0.4} />
        <Shape path={roundRect(BELL.x - 30, BELL.y - 44, 60, 8, 3)} color={teal.metal} rimOpacity={0.4} />
        <Path path={ropePath} color="#C9A46A" style="stroke" strokeWidth={3} strokeCap="round" />
        <Circle cx={BELL.x + 26} cy={handleY} r={16} color={colors.gold} opacity={ropeGlow}>
          <BlurMask blur={8} style="normal" />
        </Circle>
        <Group transform={handleT}>
          <Shape path={roundRect(BELL.x + 20, 0, 12, 18, 4)} color="#9C7440" rimOpacity={0.5} />
        </Group>
        <Group transform={bellT}>
          <Shape path="M -18 22 Q -18 -4 0 -6 Q 18 -4 18 22 L 22 26 L -22 26 Z" color={colors.gold} rimOpacity={0.7} />
          <Circle cx={0} cy={28} r={4} color="#9C7440" />
        </Group>
        {/* the train */}
        <Group transform={trainT}>
          <Path path={smokePath} color="rgba(220,235,238,0.25)" />
          {Array.from({ length: CARS }, (_, i) => car(i))}
        </Group>
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level30: LevelDef = {
  id: 30,
  chapter: 3,
  title: { en: 'Wake the City', hi: 'शहर जगाओ' },
  prompt: { en: 'Wake up the city.', hi: 'शहर को जगाओ।' },
  hints: [
    'The train can’t arrive: it doesn’t fit. Then the station bell has to ring.',
    'Make the screen wider so the whole train fits. Then use a button on the side of your phone.',
    'Turn your phone sideways (landscape) so the train pulls in, then press volume up to ring the bell and light the city. Touch only: pinch the scene outwards to widen it, then pull the bell’s rope down.',
  ],
  answer: 'Rotate to landscape, then press volume up (or pinch out, then pull the bell rope).',
  capabilities: ['orientation', 'volumeKeys', 'pinch', 'drag', 'touch'],
  wrongLines: [
    'The train is longer than your screen. Much longer.',
    'The bell rings for arrivals. Nothing has arrived.',
    'The city sleeps until the bell says so.',
    'Bells are rung, not poked.',
  ],
  idle: 'The engine’s nose idles at the left edge, puffing smoke; stars twinkle over a city of dark windows.',
  flourish: 'The bell swings and rings, and the city lights up window by window in a rising wave of warm gold, the train’s windows too.',
  Content: WakeCity,
};
