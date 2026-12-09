import { BlurMask, Circle, Group, Path, Rect } from '@shopify/react-native-skia';
import React, { useEffect, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneBox, SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import { nowMs, swipeSpeed } from '../../game/detectors';
import type { LevelDef, LevelHost } from '../../engine/types';
import { dist } from '../../game/geometry';
import { useMicBlow } from '../../services/mic';
import { colors } from '../../theme';
import { ellipse, roundRect, Shape } from '../art';
import { PermissionAsk, SceneText, teal, TealSky, useDeviceEvent, useMicStrings } from './common';

const FLAME = { x: 180, y: 236 };
/** A swipe faster than this (scene units per second) across the flame counts. */
export const FAST_SWIPE = 850;
export const SWIPES_TO_PUT_OUT = 3;

/** Whether a swipe from a to b passes across the flame (horizontally, near its height). */
export function crossesFlame(ax: number, ay: number, bx: number, by: number): boolean {
  'worklet';
  if ((ax - FLAME.x) * (bx - FLAME.x) > 0) return false; // both ends on the same side
  const t = (FLAME.x - ax) / (bx - ax || 1e-6);
  const y = ay + (by - ay) * t;
  return Math.abs(y - FLAME.y) < 60;
}

function BirthdayCandle({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const burst = useParticles(clock);
  const strings = useMicStrings();
  const [dismissed, setDismissed] = useState(false);
  const [listening, setListening] = useState(true);
  const mic = useMicBlow(listening);
  const flame = useSharedValue(1); // size
  const lean = useSharedValue(0);
  const out = useSharedValue(0);
  const smoke = useSharedValue(0);
  const done = useSharedValue(false);
  const swipes = useSharedValue<number[]>([]); // scene-clock times of recent fast swipes
  const amp = host.reducedMotion ? 0.3 : 1;

  // Ask in context: Makdi explains first, the system dialog only follows "Allow".
  const asking = mic.permission === 'undetermined' && !dismissed;
  const deniedAtStart = mic.permission === 'denied' && !dismissed;
  useEffect(() => {
    if (deniedAtStart) host.whisper(strings.denied);
  }, [deniedAtStart, host, strings.denied]);

  const putOut = () => {
    if (done.get()) return;
    done.set(true);
    setListening(false); // release the microphone straight away
    out.set(withTiming(1, { duration: 350 }));
    smoke.set(withTiming(1, { duration: 2200 }));
    host.audio.play('whoosh', { volume: 0.5, rate: 1.2 });
    setTimeout(() => {
      host.audio.play('chime', { volume: 0.5 });
      host.haptics.click();
      burst.burst(180, 300, { count: 36, speed: 130, life: 1.2 });
    }, 600);
    setTimeout(() => host.onSolved(), 2200);
  };

  useDeviceEvent(host, 'micBlow', () => putOut());

  const swipe = (fast: boolean, dir: number) => {
    if (done.get()) return;
    lean.set(withSequence(withTiming(dir * 0.7, { duration: 90 }), withSpring(0, { stiffness: 90, damping: 6 })));
    if (!fast) {
      host.whisper('Faster! A flame laughs at slow hands.');
      return;
    }
    const now = clock.get();
    const recent = [...swipes.get().filter((t) => now - t < 2.5), now];
    swipes.set(recent);
    flame.set(withTiming(Math.max(0.25, 1 - recent.length * 0.28), { duration: 200 }));
    host.audio.play('whoosh', { volume: 0.3, rate: 1.6 });
    if (recent.length >= SWIPES_TO_PUT_OUT) putOut();
    else setTimeout(() => !done.get() && flame.set(withTiming(1, { duration: 900 })), 1400);
  };

  const start = useSharedValue({ x: 0, y: 0, t: 0 });
  const pan = Gesture.Pan()
    .minDistance(10)
    .onBegin((e) => {
      start.set({ ...toScene(scene.frame.value, e.x, e.y), t: nowMs() });
    })
    .onEnd((e) => {
      if (done.value) return;
      const f = scene.frame.value;
      const b = toScene(f, e.x, e.y);
      const a = start.value;
      if (!crossesFlame(a.x, a.y, b.x, b.y)) return;
      const speed = swipeSpeed(e.velocityX / f.s, e.velocityY / f.s, b.x - a.x, b.y - a.y, nowMs() - a.t);
      scheduleOnRN(swipe, speed > FAST_SWIPE, Math.sign(b.x - a.x));
    });
  const tap = Gesture.Tap().onEnd((e) => {
    if (done.value) return;
    const p = toScene(scene.frame.value, e.x, e.y);
    if (dist(p.x, p.y, FLAME.x, FLAME.y) < 30) scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'Ouch! Fingers and flames don’t mix.');
    else if (p.y > 270 && p.y < 420 && Math.abs(p.x - 180) < 120) scheduleOnRN(host.onWrong, { x: e.x, y: e.y }, 'Cake first? Candle first.');
  });
  const gesture = Gesture.Exclusive(pan, tap);

  const flameT = useDerivedValue(() => {
    const flick = 1 + Math.sin(clock.value * 13) * 0.05 * amp + Math.sin(clock.value * 7.3) * 0.04 * amp;
    const s = flame.value * flick * (1 - out.value);
    return [{ translateX: FLAME.x }, { translateY: FLAME.y + 14 }, { skewX: lean.value + Math.sin(clock.value * 2.1) * 0.06 * amp }, { scale: Math.max(0.001, s) }];
  });
  const glowO = useDerivedValue(() => (0.45 + Math.sin(clock.value * 9) * 0.05 * amp) * flame.value * (1 - out.value));
  const smokeO = useDerivedValue(() => (smoke.value > 0 ? (1 - smoke.value) * 0.8 : 0));
  const smokePath = useDerivedValue(() => {
    const k = smoke.value;
    const top = FLAME.y + 8 - k * 120;
    return `M ${FLAME.x} ${FLAME.y + 10} Q ${FLAME.x + 14} ${FLAME.y - 20 - k * 30} ${FLAME.x - 4} ${(FLAME.y + top) / 2} Q ${FLAME.x - 18} ${top + 20} ${FLAME.x + 6} ${top}`;
  });
  const roomO = useDerivedValue(() => out.value * 0.25);
  const wishO = useDerivedValue(() => Math.max(0, smoke.value - 0.25) * 1.4);
  const micO = useDerivedValue(() => (mic.permission === 'granted' && listening ? 0.5 + 0.3 * Math.sin(clock.value * 3) : 0));

  return (
    <>
      <SceneView
        scene={scene}
        gesture={gesture}
        label="A birthday cake with pink frosting on a table in a dim room. One candle stands on top with a flickering flame."
        overlay={
          <SceneBox scene={scene} x={80} y={120} w={200} h={40} opacity={wishO}>
            <SceneText size={22} color={teal.paper}>
              Make a wish!
            </SceneText>
          </SceneBox>
        }
      >
        <TealSky />
        <Circle cx={FLAME.x} cy={FLAME.y} r={190} color="#FFB347" opacity={glowO}>
          <BlurMask blur={70} style="normal" />
        </Circle>
        <Rect x={-400} y={410} width={1200} height={400} color="#3A2A2E" />
        <Path path={ellipse(180, 412, 150, 18)} color="#4A3639" />
        {/* plate and cake */}
        <Path path={ellipse(180, 404, 120, 16)} color="#E9F0F2" />
        <Shape path={roundRect(84, 300, 192, 100, 14)} color="#F3B7C6" rimOpacity={0.45} />
        <Path path="M 84 318 Q 100 340 116 318 Q 132 340 148 318 Q 164 340 180 318 Q 196 340 212 318 Q 228 340 244 318 Q 260 340 276 318 L 276 306 L 84 306 Z" color="#FFF4F7" />
        {[104, 142, 180, 218, 256].map((x, i) => (
          <Circle key={x} cx={x} cy={372} r={4} color={i % 2 ? teal.glow : colors.gold} />
        ))}
        {/* candle */}
        <Shape path={roundRect(172, 250, 16, 56, 3)} color="#BFE9EE" rimOpacity={0.4} />
        <Path path="M 172 262 L 188 254 M 172 278 L 188 270 M 172 294 L 188 286" color={teal.soft} style="stroke" strokeWidth={3} />
        <Path path="M 180 250 L 180 242" color="#3A2A2E" style="stroke" strokeWidth={2} />
        {/* flame */}
        <Group transform={flameT}>
          <Path path="M 0 -30 C 10 -16 12 -6 12 0 C 12 8 6 13 0 13 C -6 13 -12 8 -12 0 C -12 -6 -10 -16 0 -30 Z" color="#FFB13B" />
          <Path path="M 0 -16 C 5 -8 6 -3 6 1 C 6 6 3 8 0 8 C -3 8 -6 6 -6 1 C -6 -3 -5 -8 0 -16 Z" color="#FFF2C2" />
        </Group>
        <Group opacity={smokeO}>
          <Path path={smokePath} color="rgba(220,230,232,0.7)" style="stroke" strokeWidth={4} strokeCap="round">
            <BlurMask blur={3} style="normal" />
          </Path>
        </Group>
        {/* a small "listening" ring when the microphone is on */}
        <Group opacity={micO}>
          <Circle cx={330} cy={30} r={8} color={teal.glow} style="stroke" strokeWidth={1.5} />
          <Circle cx={330} cy={30} r={3} color={teal.glow} />
        </Group>
        <Rect x={-400} y={-400} width={1200} height={1400} color="#000" opacity={roomO} />
        <Path path={burst.path} color={colors.gold} />
      </SceneView>
      {asking && (
        <PermissionAsk
          title={strings.title}
          body={strings.body}
          allow={strings.allow}
          notNow={strings.notNow}
          onAllow={() => {
            setDismissed(true);
            mic.request().then((ok) => {
              if (!ok) host.whisper(strings.denied);
            });
          }}
          onNotNow={() => {
            setDismissed(true);
            host.whisper(strings.denied);
          }}
        />
      )}
    </>
  );
}

export const level28: LevelDef = {
  id: 28,
  chapter: 3,
  title: { en: 'Birthday Candle', hi: 'जन्मदिन की मोमबत्ती' },
  prompt: { en: 'Blow out the candle.', hi: 'मोमबत्ती बुझाओ।' },
  hints: [
    'How do you put out a birthday candle? Do exactly that.',
    'Your phone has a microphone at the bottom. It can feel your breath.',
    'Blow gently into the microphone (allow it when asked; nothing is recorded). Touch only: swipe across the flame very fast, three times in a row.',
  ],
  answer: 'Blow into the microphone (or swipe across the flame very fast 3 times).',
  capabilities: ['mic', 'drag', 'touch'],
  wrongLines: ['Ouch! Fingers and flames don’t mix.', 'Cake first? Candle first.', 'The flame just giggles.', 'Make a wish. Then blow.'],
  idle: 'The candle flame flickers and sways, throwing a warm, breathing glow across the room.',
  flourish: 'The flame puffs out, a curl of smoke rises, the room dims and “Make a wish!” appears amid gold sparkles.',
  Content: BirthdayCandle,
};
