import { BlurMask, Circle, Group, Path, Rect } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useFrameCallback, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { wiggleStroke, type WiggleState } from '../../game/detectors';
import { dist } from '../../game/geometry';
import { colors } from '../../theme';
import { ellipse, Shape } from '../art';
import { inRect, TealSky, useDeviceEvent } from './common';

const APPLE_HOME = { x: 236, y: 176 };
const GROUND = 452;
const TRUNK = { x: 160, y: 270, w: 40, h: 190 };
/** Back-and-forth swipes on the trunk that shake the apple loose. */
export const WIGGLES = 6;

function AppleTree({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const sway = useSharedValue(0); // decaying shake energy
  const ax = useSharedValue(APPLE_HOME.x);
  const ay = useSharedValue(APPLE_HOME.y);
  const vy = useSharedValue(0);
  const vx = useSharedValue(0);
  const falling = useSharedValue(0); // 0 on branch, 1 falling, 2 resting on the ground
  const picked = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0.3 : 1;

  const drop = () => {
    if (falling.get()) return;
    falling.set(1);
    vx.set(-30);
    vy.set(-40);
    host.audio.play('pluck', { volume: 0.5, rate: 0.7 });
  };
  const shakeTree = (power: number) => {
    sway.set(Math.min(1.4, sway.get() + power));
    host.audio.play('whoosh', { volume: 0.2 + power * 0.2, rate: 1.4 });
    host.haptics.lowTick();
  };
  const landed = () => {
    host.audio.play('thud', { volume: 0.5, rate: 1.3 });
    host.whisper('It fell! Now pick it up.');
  };
  const pick = () => {
    done.set(true);
    picked.set(withTiming(1, { duration: 500 }));
    host.audio.play('chime', { volume: 0.5 });
    host.haptics.click();
    burst.burst(ax.get(), ay.get(), { count: 30, speed: 110, life: 1.1 });
    setTimeout(() => host.onSolved(), 1500);
  };

  useDeviceEvent(host, 'shake', () => {
    shakeTree(1.2);
    drop();
  });

  useFrameCallback((f) => {
    if (host.frozen.value) return;
    const dt = Math.min(50, f.timeSincePreviousFrame ?? 16) / 1000;
    sway.set(sway.value * (Math.pow(0.12, dt)));
    if (falling.value === 1) {
      vy.set(vy.value + (900 * dt));
      ax.value += vx.value * dt;
      ay.value += vy.value * dt;
      if (ay.value >= GROUND) {
        ay.value = GROUND;
        if (Math.abs(vy.value) > 120) {
          vy.set(-vy.value * 0.38);
          vx.set(vx.value * (0.6));
        } else {
          falling.set(2);
          scheduleOnRN(landed);
        }
      }
    }
  });

  const more = () => host.whisper('More! Back and forth, fast.');
  const onTrunk = useSharedValue(false);
  // every reversal of at least ~26 units along the trunk is one stroke of the wiggle
  const stroke = useSharedValue({ anchor: 0, dir: 0 });
  const wig = useSharedValue<WiggleState>({ dir: 0, last: -10, count: 0 });
  const track = (x: number, end: boolean) => {
    'worklet';
    if (done.value || falling.value) return;
    const st = stroke.value;
    const dx = x - st.anchor;
    if (Math.abs(dx) >= 26 && Math.sign(dx) !== st.dir) {
      const w = wiggleStroke(wig.value, dx, clock.value, 26, 0.7);
      wig.set(w);
      stroke.set({ anchor: x, dir: Math.sign(dx) });
      scheduleOnRN(shakeTree, 0.25);
      if (w.count >= WIGGLES) scheduleOnRN(drop);
    } else if (Math.sign(dx) === st.dir && dx !== 0) {
      stroke.set({ anchor: st.dir > 0 ? Math.max(st.anchor, x) : Math.min(st.anchor, x), dir: st.dir });
    }
    if (end) {
      stroke.set({ anchor: 0, dir: 0 });
      if (wig.value.count > 0 && wig.value.count < 3) scheduleOnRN(more);
    }
  };
  const pan = Gesture.Pan()
    .minDistance(6)
    .onBegin((e) => {
      const p = toScene(scene.frame.value, e.x, e.y);
      onTrunk.set(inRect(p.x, p.y, TRUNK, 26));
      stroke.set({ anchor: 0, dir: 0 });
    })
    .onUpdate((e) => {
      if (onTrunk.value) track(e.translationX / scene.frame.value.s, false);
    })
    .onEnd((e) => {
      if (onTrunk.value) track(e.translationX / scene.frame.value.s, true);
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (falling.value === 2 && dist(p.x, p.y, ax.value, ay.value - 12) < 40) {
      scheduleOnRN(pick);
      return;
    }
    if (falling.value === 0 && dist(p.x, p.y, ax.value, ay.value) < 34) {
      scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'Out of reach. Even on tiptoe.');
    } else if (inRect(p.x, p.y, TRUNK, 8)) {
      sway.set(Math.min(1.4, sway.value + 0.1));
      scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'A gentle pat won’t do it.');
    } else if (falling.value === 0 && dist(p.x, p.y, 180, 190) < 110) {
      sway.set(Math.min(1.4, sway.value + 0.08));
      scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'The leaves rustle. The apple doesn’t care.');
    }
  });

  const gesture = Gesture.Exclusive(pan, tap);

  const treeT = useDerivedValue(() => {
    const s = Math.sin(clock.value * 18) * sway.value * 0.06 * amp + Math.sin(clock.value * 0.8) * 0.01 * amp;
    return [{ translateX: 180 }, { translateY: 460 }, { rotate: s }, { translateX: -180 }, { translateY: -460 }];
  });
  const appleT = useDerivedValue(() => {
    if (falling.value === 0) {
      // rides along with the swaying branch
      const s = Math.sin(clock.value * 18) * sway.value * 0.06 * amp + Math.sin(clock.value * 0.8) * 0.01 * amp;
      const dx = APPLE_HOME.x - 180;
      const dy = APPLE_HOME.y - 460;
      return [{ translateX: 180 + dx * Math.cos(s) - dy * Math.sin(s) }, { translateY: 460 + dx * Math.sin(s) + dy * Math.cos(s) }];
    }
    return [{ translateX: ax.value }, { translateY: ay.value - picked.value * 60 }, { scale: 1 + picked.value * 0.3 }];
  });
  const appleO = useDerivedValue(() => 1 - Math.max(0, picked.value - 0.6) * 2.5);
  const shadowO = useDerivedValue(() => (falling.value ? 0.35 * Math.min(1, (ay.value - 300) / 150) : 0));
  const glowO = useDerivedValue(() => (falling.value === 2 && !done.value ? 0.35 + 0.25 * Math.sin(clock.value * 4) : 0));

  const leaves: [number, number, number][] = [
    [180, 160, 70],
    [120, 200, 54],
    [240, 200, 56],
    [150, 120, 48],
    [214, 124, 46],
    [180, 230, 52],
  ];

  return (
    <SceneView
      scene={scene}
      gesture={gesture}
      label="A leafy tree on a grassy hill at dusk. One red apple hangs from a high branch, far out of reach."
    >
      <TealSky />
      <Circle cx={300} cy={80} r={22} color="#F7E7B5" opacity={0.85}>
        <BlurMask blur={4} style="solid" />
      </Circle>
      <Rect x={-400} y={448} width={1200} height={400} color="#1E4A3A" />
      <Path path={`M -400 460 Q 180 420 760 460 L 760 900 L -400 900 Z`} color="#245A45" />
      <Path path={ellipse(180, 462, 90, 10)} color="rgba(0,0,0,0.3)" />
      <Group transform={treeT}>
        <Shape path={`M ${TRUNK.x + 6} ${TRUNK.y + TRUNK.h} Q ${TRUNK.x + 12} ${TRUNK.y + 60} ${TRUNK.x} ${TRUNK.y} L ${TRUNK.x + TRUNK.w} ${TRUNK.y} Q ${TRUNK.x + 28} ${TRUNK.y + 60} ${TRUNK.x + TRUNK.w - 6} ${TRUNK.y + TRUNK.h} Z`} color="#6B4A35" rimOpacity={0.4} />
        <Path path="M 186 260 Q 210 220 236 180" color="#6B4A35" style="stroke" strokeWidth={8} strokeCap="round" />
        {leaves.map(([x, y, r], i) => (
          <Circle key={i} cx={x} cy={y} r={r} color={i % 2 ? '#2F7A55' : '#378C61'} />
        ))}
        <Path path="M 132 150 Q 150 130 172 132 M 196 112 Q 220 100 236 116" color="rgba(255,255,255,0.18)" style="stroke" strokeWidth={4} strokeCap="round" />
      </Group>
      <Circle cx={ax} cy={GROUND + 10} r={14} color="#000" opacity={shadowO}>
        <BlurMask blur={4} style="normal" />
      </Circle>
      <Group transform={appleT} opacity={appleO}>
        <Circle cx={0} cy={0} r={26} color={colors.gold} opacity={glowO}>
          <BlurMask blur={10} style="normal" />
        </Circle>
        <Path path="M 0 -10 C -18 -20 -22 6 -10 14 C -4 18 4 18 10 14 C 22 6 18 -20 0 -10 Z" color="#D9433C" />
        <Path path="M -8 -6 Q -12 0 -9 6" color="rgba(255,255,255,0.45)" style="stroke" strokeWidth={2.5} strokeCap="round" />
        <Path path="M 0 -10 L 2 -18" color="#5A3A22" style="stroke" strokeWidth={2} />
        <Path path="M 2 -16 Q 10 -22 14 -14 Q 6 -12 2 -16 Z" color="#4FA36A" />
      </Group>
      <Path path={burst.path} color={colors.gold} />
    </SceneView>
  );
}

export const level26: LevelDef = {
  id: 26,
  chapter: 3,
  title: { en: 'Apple Tree', hi: 'सेब का पेड़' },
  prompt: { en: 'Get the apple.', hi: 'सेब लो।' },
  hints: [
    'You can’t reach it. Could the tree bring it down to you?',
    'Trees drop fruit when they’re shaken. Your phone can shake too.',
    'Shake your phone; the apple falls, then tap it to pick it up. Touch only: swipe the trunk quickly left and right six times, then tap the fallen apple.',
  ],
  answer: 'Shake the phone (or swipe the trunk back and forth 6 times), then pick up the apple.',
  capabilities: ['accelerometer', 'drag', 'touch'],
  wrongLines: ['Out of reach. Even on tiptoe.', 'A gentle pat won’t do it.', 'The leaves rustle. The apple doesn’t care.', 'Apples don’t come when called.'],
  idle: 'The tree sways faintly in the evening breeze, the apple bobbing on its branch.',
  flourish: 'The tree shakes, the apple drops and bounces into the grass; when picked it lifts up glowing in a burst of gold.',
  Content: AppleTree,
};
