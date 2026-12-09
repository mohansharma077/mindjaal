import { BlurMask, Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withDelay, withSequence, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { colors, spring } from '../../theme';
import { Ground, Shape, Sky, ellipse } from '../art';

const WATER = 340;
const ROD_BASE = { x: 54, y: 352 };
const TIP = { x: 196, y: 176 };
const HOOK = { x: 196, y: 300 };
const CAST = { x: 284, y: 420 };
const APPLE = { x: 70, y: 430 };
const WORM_HOME = { x: 84, y: 418 };

function GoneFishing({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const splash = useParticles(clock);
  const wormX = useSharedValue(WORM_HOME.x);
  const wormY = useSharedValue(WORM_HOME.y);
  const wormDrag = useSharedValue(false);
  const baited = useSharedValue(0);
  const scare = useSharedValue(0);
  const cast = useSharedValue(0); // hook travels tip→water
  const bite = useSharedValue(0); // fish swims to the hook
  const reel = useSharedValue(0); // hook + fish fly up
  const busy = useSharedValue(false);
  const off = useSharedValue({ x: 0, y: 0 });
  const amp = host.reducedMotion ? 0 : 1;

  const hookPos = () => {
    'worklet';
    const c = cast.value;
    const r = reel.value;
    const x = HOOK.x + (CAST.x - HOOK.x) * c;
    const y = HOOK.y + (CAST.y - HOOK.y) * c - Math.sin(c * Math.PI) * 80;
    return { x: x + (TIP.x + 30 - x) * r, y: y + (TIP.y - 30 - y) * r };
  };

  const onBait = () => {
    host.audio.play('pluck', { rate: 1.3, volume: 0.6 });
    host.haptics.click();
  };
  const onScare = (x: number, y: number) => {
    host.audio.play('splash', { volume: 0.4 });
    host.onWrong({ x, y });
  };
  const onCast = () => {
    host.audio.play('whoosh', { volume: 0.6 });
    setTimeout(() => {
      host.audio.play('splash', { volume: 0.7 });
      splash.burst(CAST.x, WATER + 6, { count: 18, speed: 110, life: 0.7, size: 2.4, gravity: 380, angle: -Math.PI / 2, spread: 2 });
    }, 550);
    setTimeout(() => {
      host.haptics.heavy();
      host.audio.play('splash');
      splash.burst(CAST.x, WATER + 6, { count: 26, speed: 160, life: 0.9, size: 2.8, gravity: 380, angle: -Math.PI / 2, spread: 2 });
    }, 1900);
    setTimeout(() => host.onSolved(), 3300);
  };
  const tick = () => host.haptics.tick();

  const pan = Gesture.Pan()
    .minDistance(2)
    .onBegin((e) => {
      if (baited.value || busy.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      if (dist(p.x, p.y, wormX.value, wormY.value) < 28) {
        wormDrag.value = true;
        off.value = { x: wormX.value - p.x, y: wormY.value - p.y };
        scheduleOnRN(tick);
      }
    })
    .onUpdate((e) => {
      if (!wormDrag.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      wormX.value = p.x + off.value.x;
      wormY.value = p.y + off.value.y;
    })
    .onFinalize(() => {
      if (!wormDrag.value) return;
      wormDrag.value = false;
      if (dist(wormX.value, wormY.value, HOOK.x, HOOK.y) < 36) {
        baited.value = 1;
        scheduleOnRN(onBait);
      } else {
        wormX.value = withSpring(WORM_HOME.x, spring);
        wormY.value = withSpring(WORM_HOME.y, spring);
      }
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (busy.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    // distance to the rod segment
    const vx = TIP.x - ROD_BASE.x;
    const vy = TIP.y - ROD_BASE.y;
    const t = Math.max(0, Math.min(1, ((p.x - ROD_BASE.x) * vx + (p.y - ROD_BASE.y) * vy) / (vx * vx + vy * vy)));
    const d = dist(p.x, p.y, ROD_BASE.x + vx * t, ROD_BASE.y + vy * t);
    const onRod = d < 26 || dist(p.x, p.y, HOOK.x, HOOK.y) < 26;
    if (!onRod) return;
    if (!baited.value) {
      scare.value = withSequence(withTiming(1, { duration: 250 }), withDelay(1600, withTiming(0, { duration: 900 })));
      scheduleOnRN(onScare, e.x, e.y);
      return;
    }
    busy.value = true;
    cast.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.quad) });
    bite.value = withDelay(700, withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.sin) }));
    reel.value = withDelay(1950, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
    scheduleOnRN(onCast);
  });

  const gesture = Gesture.Race(pan, tap);

  // Three fish; fish 0 is the one that bites.
  const fishPath = (i: number) => {
    'worklet';
    const t = clock.value;
    const dir = i % 2 === 0 ? 1 : -1;
    let x = 230 + Math.sin(t * (0.35 + i * 0.12) + i * 2) * 80 * dir;
    let y = 400 + i * 42 + Math.sin(t * 1.3 + i) * 5 * amp;
    const heading = Math.cos(t * (0.35 + i * 0.12) + i * 2) * dir;
    // scared fish dart to the far side
    x += scare.value * (x > 230 ? 160 : -160);
    if (i === 0 && bite.value > 0) {
      const h = hookPos();
      x += (h.x - 14 - x) * bite.value;
      y += (h.y + 6 - y) * bite.value;
    }
    return { x, y, face: i === 0 && bite.value > 0.5 ? 1 : heading >= 0 ? 1 : -1 };
  };

  const fish = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    for (let i = 0; i < 3; i++) {
      if (i === 0 && reel.value > 0.05) continue; // it's on the hook now
      const f = fishPath(i);
      const s = f.face;
      p.addOval({ x: f.x - 16, y: f.y - 7, width: 32, height: 14 });
      p.moveTo(f.x - 14 * s, f.y);
      p.lineTo(f.x - 26 * s, f.y - 8);
      p.lineTo(f.x - 26 * s, f.y + 8);
      p.close();
    }
    return p.detach();
  });
  const fishOpacity = useDerivedValue(() => 1 - scare.value * 0.85);
  const line = useDerivedValue(() => {
    const h = hookPos();
    const sag = 20 * (1 - reel.value);
    return `M ${TIP.x} ${TIP.y} Q ${(TIP.x + h.x) / 2} ${(TIP.y + h.y) / 2 + sag} ${h.x} ${h.y}`;
  });
  const hookX = useDerivedValue(() => hookPos().x);
  const hookY = useDerivedValue(() => hookPos().y);
  const hookT = useDerivedValue(() => [{ translateX: hookX.value }, { translateY: hookY.value }]);
  const wormT = useDerivedValue(() => {
    if (baited.value) return [{ translateX: hookX.value - 4 }, { translateY: hookY.value + 6 }];
    return [{ translateX: wormX.value }, { translateY: wormY.value + Math.sin(clock.value * 4) * 1.2 * amp }];
  });
  const caught = useDerivedValue(() => (reel.value > 0.05 ? 1 : 0));
  const ripples = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    for (let i = 0; i < 4; i++) {
      const k = (clock.value * 0.25 + i / 4) % 1;
      p.addOval({ x: 160 + i * 40 - k * 20, y: WATER + 18 + i * 30, width: 30 + k * 40, height: 4 });
    }
    return p.detach();
  });

  return (
    <SceneView scene={scene} gesture={gesture} label="A fishing rod on a grassy bank by a pond with fish. An apple with a worm lies on the grass.">
      <Sky top="#F6C589" bottom="#FBE6C8" />
      <Path path={`M 110 ${WATER} L 560 ${WATER} L 560 900 L 110 900 Z`} color="#3D7FA6" />
      <Path path={`M 110 ${WATER} L 560 ${WATER} L 560 ${WATER + 30} L 110 ${WATER + 30} Z`} color="#6FB2D2" opacity={0.6} />
      <Path path={ripples} color="#BFE4F2" style="stroke" strokeWidth={1} opacity={0.5} />
      <Group opacity={fishOpacity}>
        <Path path={fish} color="#F29E4C" />
      </Group>
      {/* bank */}
      <Shape path={`M -200 ${WATER - 6} L 120 ${WATER - 6} Q 150 ${WATER + 60} 130 600 L -200 600 Z`} color="#6E9B4E" />
      <Ground y={560} color="#5A8540" />
      {/* apple + worm */}
      <Shape path={ellipse(APPLE.x, APPLE.y, 22, 20)} color="#C93D52" />
      <Path path={`M ${APPLE.x} ${APPLE.y - 20} q 3 -8 10 -10`} color="#6B4A2E" style="stroke" strokeWidth={2.5} />
      <Path path={ellipse(WORM_HOME.x - 10, WORM_HOME.y + 2, 4, 3.5)} color="#5A1E28" />
      <Group transform={wormT}>
        <Path path="M -10 0 q 5 -8 10 0 q 5 8 10 0" color="#7A3A46" style="stroke" strokeWidth={7.5} strokeCap="round" />
        <Path path="M -10 0 q 5 -8 10 0 q 5 8 10 0" color="#FFB3C1" style="stroke" strokeWidth={5.5} strokeCap="round" />
        <Circle cx={10} cy={-1} r={1.3} color="#3A1E24" />
      </Group>
      {/* rod + line */}
      <Path path={`M ${ROD_BASE.x} ${ROD_BASE.y} L ${TIP.x} ${TIP.y}`} color="#6B4A2E" style="stroke" strokeWidth={5} strokeCap="round" />
      <Path path={`M ${ROD_BASE.x} ${ROD_BASE.y} L ${TIP.x} ${TIP.y}`} color={colors.gold} style="stroke" strokeWidth={1} opacity={0.5} />
      <Circle cx={ROD_BASE.x + 22} cy={ROD_BASE.y - 26} r={7} color="#8C8C99" />
      <Path path={line} color="#F4F0E6" style="stroke" strokeWidth={1} />
      <Group transform={hookT}>
        <Path path="M 0 0 L 0 10 q 0 6 -6 6 q -5 0 -5 -5" color="#C9C9D6" style="stroke" strokeWidth={1.6} strokeCap="round" />
        <Group opacity={caught}>
          <Path path="M -16 22 a 16 7 0 1 0 32 0 a 16 7 0 1 0 -32 0 M 14 22 L 26 14 L 26 30 Z" color="#F29E4C" />
          <Circle cx={-8} cy={20} r={1.6} color="#2A1A10" />
        </Group>
      </Group>
      <Path path={splash.path} color="#DFF3FA">
        <BlurMask blur={1} style="solid" />
      </Path>
    </SceneView>
  );
}

export const level6: LevelDef = {
  id: 6,
  chapter: 1,
  title: { en: 'Gone Fishing', hi: 'मछली पकड़ो' },
  prompt: { en: 'Catch a fish.', hi: 'एक मछली पकड़ो।' },
  hints: [
    'Fish are not impressed by bare metal.',
    'Every good angler baits the hook first. Something wriggly lives in that apple.',
    'Drag the worm out of the apple onto the hook, then tap the rod to cast. (Touch only.)',
  ],
  answer: 'Bait the hook with the worm from the apple, then cast.',
  capabilities: ['drag', 'touch'],
  wrongLines: [
    'The fish saw an empty hook and laughed.',
    'Splash! Every fish in the pond now knows your plan.',
    'Fish: 1. You: still thinking.',
    'An empty hook is just a very small, sad anchor.',
  ],
  idle: 'Fish glide back and forth, ripples drift across the pond, the worm wriggles in the apple.',
  flourish: 'The line arcs out, the bobber dips, and a fish leaps up on the hook in a shower of droplets.',
  Content: GoneFishing,
};
