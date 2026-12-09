import { BlurMask, Circle, Group, Path, Rect, RoundedRect } from '@shopify/react-native-skia';
import React from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SceneView, toScene, useParticles, useScene, useSceneClock } from '../../engine/scene';
import type { LevelDef, LevelHost } from '../../engine/types';
import { clamp, dist } from '../../game/geometry';
import { springSoft } from '../../theme';
import { Ground, RIM, Shape, Sky, ellipse } from '../art';

const LANTERN = { x: 262, y: 210, w: 70, h: 92 };
const R = [26, 23];
const HOME = [
  { x: 96, y: 470 },
  { x: 176, y: 476 },
];
const STRIKES_NEEDED = 3;

function DarkLantern({ host }: { host: LevelHost }) {
  const scene = useScene();
  const clock = useSceneClock(host.frozen);
  const sparks = useParticles(clock);
  const sx = [useSharedValue(HOME[0].x), useSharedValue(HOME[1].x)];
  const sy = [useSharedValue(HOME[0].y), useSharedValue(HOME[1].y)];
  const drag = useSharedValue(-1); // 0/1 stone, 2 ember
  const off = useSharedValue({ x: 0, y: 0 });
  const contact = useSharedValue(false);
  const strikes = useSharedValue(0);
  const ember = useSharedValue({ x: 0, y: 0, on: 0 });
  const lit = useSharedValue(0);
  const done = useSharedValue(false);
  const amp = host.reducedMotion ? 0 : 1;

  const onStrike = (x: number, y: number, n: number) => {
    host.audio.play('spark', { volume: 0.6 + n * 0.15 });
    host.haptics.click();
    sparks.burst(x, y, { count: 10 + n * 8, speed: 120 + n * 40, life: 0.5 + n * 0.1, size: 1.8 + n * 0.4, gravity: 300 });
    if (n === STRIKES_NEEDED) host.whisper('One spark stayed alive…');
  };
  const onLit = () => {
    host.audio.play('chime', { volume: 0.4, rate: 1.5 });
    host.haptics.heavy();
    sparks.burst(LANTERN.x, LANTERN.y + 10, { count: 40, speed: 160, life: 1.1, size: 2.4 });
    setTimeout(() => host.onSolved(), 1500);
  };
  const tapLantern = (x: number, y: number) => host.onWrong({ x, y });
  const tick = () => host.haptics.tick();

  const pan = Gesture.Pan()
    .minDistance(1)
    .onBegin((e) => {
      if (done.value) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      if (ember.value.on && dist(p.x, p.y, ember.value.x, ember.value.y) < 30) {
        drag.value = 2;
        off.value = { x: ember.value.x - p.x, y: ember.value.y - p.y };
        scheduleOnRN(tick);
        return;
      }
      for (let i = 0; i < 2; i++) {
        if (dist(p.x, p.y, sx[i].value, sy[i].value) < R[i] + 16) {
          drag.value = i;
          off.value = { x: sx[i].value - p.x, y: sy[i].value - p.y };
          scheduleOnRN(tick);
          return;
        }
      }
    })
    .onUpdate((e) => {
      const d = drag.value;
      if (d < 0) return;
      const p = toScene(scene.frame.value, e.x, e.y);
      const nx = clamp(p.x + off.value.x, 20, 340);
      const ny = clamp(p.y + off.value.y, 120, 520);
      if (d === 2) {
        ember.value = { x: nx, y: ny, on: 1 };
        return;
      }
      const o = 1 - d;
      const ox = sx[o].value;
      const oy = sy[o].value;
      const minD = R[0] + R[1];
      // Swept test: fast flicks must not tunnel through the other stone.
      const x0 = sx[d].value;
      const y0 = sy[d].value;
      const mx = nx - x0;
      const my = ny - y0;
      const fx = x0 - ox;
      const fy = y0 - oy;
      const a = mx * mx + my * my;
      const b = 2 * (fx * mx + fy * my);
      const c = fx * fx + fy * fy - minD * minD;
      let hitX = nx;
      let hitY = ny;
      let hit = false;
      if (Math.hypot(nx - ox, ny - oy) < minD) {
        // Pushing into the other stone: stay pressed against it on the side we
        // came from (never pop through to the far side).
        const dd = Math.max(0.001, Math.hypot(x0 - ox, y0 - oy));
        hitX = ox + ((x0 - ox) / dd) * minD;
        hitY = oy + ((y0 - oy) / dd) * minD;
        hit = true;
      }
      // c ≈ 0 when already resting against the other stone: still sweep.
      if (c > -1 && a > 0) {
        const disc = b * b - 4 * a * c;
        if (disc >= 0) {
          const t = (-b - Math.sqrt(disc)) / (2 * a);
          if (t >= -0.02 && t <= 1) {
            const tc = Math.max(0, t);
            hitX = x0 + mx * tc;
            hitY = y0 + my * tc;
            hit = true;
          }
        }
      }
      sx[d].value = hitX;
      sy[d].value = hitY;
      if (hit) {
        // Gesture velocity, or the size of this step at ~60 events/s (sparse event streams).
        const speed = Math.max(Math.hypot(e.velocityX, e.velocityY) / scene.frame.value.s, Math.hypot(nx - x0, ny - y0) * 60);
        if (!contact.value && speed > 220 && strikes.value < STRIKES_NEEDED) {
          contact.value = true;
          strikes.value += 1;
          const ux = (hitX - ox) / minD;
          const uy = (hitY - oy) / minD;
          const cx = ox + ux * R[o];
          const cy = oy + uy * R[o];
          scheduleOnRN(onStrike, cx, cy, strikes.value);
          if (strikes.value === STRIKES_NEEDED) ember.value = { x: cx, y: cy - 30, on: 1 };
        }
      } else if (Math.hypot(hitX - ox, hitY - oy) > minD + 10) {
        contact.value = false;
      }
    })
    .onFinalize(() => {
      const d = drag.value;
      drag.value = -1;
      if (d === 2) {
        const em = ember.value;
        const inside =
          em.x > LANTERN.x - LANTERN.w / 2 - 8 && em.x < LANTERN.x + LANTERN.w / 2 + 8 &&
          em.y > LANTERN.y - LANTERN.h / 2 - 8 && em.y < LANTERN.y + LANTERN.h / 2 + 8;
        if (inside && !done.value) {
          done.value = true;
          ember.value = { x: LANTERN.x, y: LANTERN.y + 12, on: 0 };
          lit.value = withTiming(1, { duration: 900 });
          scheduleOnRN(onLit);
        }
      } else if (d >= 0) {
        // stones settle onto the ground
        sy[d].value = withSpring(Math.max(sy[d].value, 440), springSoft);
      }
    });

  const tap = Gesture.Tap().onEnd((e) => {
    const p = toScene(scene.frame.value, e.x, e.y);
    if (!done.value && Math.abs(p.x - LANTERN.x) < 44 && Math.abs(p.y - LANTERN.y) < 56) scheduleOnRN(tapLantern, e.x, e.y);
  });

  const gesture = Gesture.Race(pan, tap);

  const swing = useDerivedValue(() => [
    { translateX: LANTERN.x },
    { translateY: 40 },
    { rotate: Math.sin(clock.value * 0.9) * 0.03 * amp },
    { translateX: -LANTERN.x },
    { translateY: -40 },
  ]);
  const emberX = useDerivedValue(() => ember.value.x + Math.sin(clock.value * 3) * 1.5 * amp);
  const emberY = useDerivedValue(() => ember.value.y + Math.sin(clock.value * 2.2) * 3 * amp);
  const emberO = useDerivedValue(() => ember.value.on);
  const emberGlow = useDerivedValue(() => ember.value.on * (0.6 + 0.3 * Math.sin(clock.value * 8)));
  const flame = useDerivedValue(() => {
    const f = Math.sin(clock.value * 11) * 2 * amp;
    const x = LANTERN.x;
    const y = LANTERN.y + 18;
    return `M ${x} ${y} Q ${x - 10} ${y - 12} ${x + f * 0.5} ${y - 30 - f} Q ${x + 10} ${y - 12} ${x} ${y} Z`;
  });
  const warm = useDerivedValue(() => 0.35 * lit.value);
  const glowR = useDerivedValue(() => 60 + lit.value * 120 + Math.sin(clock.value * 6) * 4 * lit.value);
  const s0x = sx[0];
  const s0y = sy[0];
  const s1x = sx[1];
  const s1y = sy[1];

  return (
    <SceneView scene={scene} gesture={gesture} label="A dark night with an unlit lantern hanging from a post, and two flint stones on the ground.">
      <Sky top="#0A0D1C" bottom="#1E2240" />
      <Rect x={-400} y={-400} width={1200} height={1400} color="#FFB347" opacity={warm} />
      <Ground y={430} color="#191C2E" top="#262A44" />
      {/* post */}
      <Shape path="M 310 520 L 316 90 L 324 90 L 320 520 Z" color="#3B2C26" />
      <Shape path="M 236 96 L 324 96 L 324 104 L 236 104 Z" color="#3B2C26" />
      <Group transform={swing}>
        <Path path={`M ${LANTERN.x} 104 L ${LANTERN.x} ${LANTERN.y - LANTERN.h / 2 - 8}`} color="#8C7A66" style="stroke" strokeWidth={2} />
        <Circle cx={LANTERN.x} cy={LANTERN.y} r={glowR} color="#FFC266" opacity={lit}>
          <BlurMask blur={40} style="normal" />
        </Circle>
        <RoundedRect x={LANTERN.x - LANTERN.w / 2} y={LANTERN.y - LANTERN.h / 2} width={LANTERN.w} height={LANTERN.h} r={12} color="#2B2F4A" />
        <RoundedRect x={LANTERN.x - LANTERN.w / 2 + 8} y={LANTERN.y - LANTERN.h / 2 + 10} width={LANTERN.w - 16} height={LANTERN.h - 20} r={8} color="#3A4166" opacity={0.9} />
        <Path path={flame} color="#FFD27A" opacity={lit}>
          <BlurMask blur={2} style="solid" />
        </Path>
        <RoundedRect x={LANTERN.x - LANTERN.w / 2} y={LANTERN.y - LANTERN.h / 2} width={LANTERN.w} height={LANTERN.h} r={12} color={RIM} style="stroke" strokeWidth={1.4} />
        <Path path={`M ${LANTERN.x - 26} ${LANTERN.y - LANTERN.h / 2} L ${LANTERN.x - 14} ${LANTERN.y - LANTERN.h / 2 - 10} L ${LANTERN.x + 14} ${LANTERN.y - LANTERN.h / 2 - 10} L ${LANTERN.x + 26} ${LANTERN.y - LANTERN.h / 2} Z`} color="#4A4F72" />
      </Group>
      {/* flint stones */}
      <Group>
        <Circle cx={s0x} cy={s0y} r={R[0]} color="#59607E" />
        <Circle cx={s0x} cy={s0y} r={R[0]} color={RIM} style="stroke" strokeWidth={1.2} opacity={0.6} />
        <Circle cx={s1x} cy={s1y} r={R[1]} color="#6B6378" />
        <Circle cx={s1x} cy={s1y} r={R[1]} color={RIM} style="stroke" strokeWidth={1.2} opacity={0.6} />
      </Group>
      <Path path={sparks.path} color="#FFD27A">
        <BlurMask blur={1.5} style="solid" />
      </Path>
      {/* the surviving ember */}
      <Circle cx={emberX} cy={emberY} r={16} color="#FF9D3A" opacity={emberGlow}>
        <BlurMask blur={10} style="normal" />
      </Circle>
      <Circle cx={emberX} cy={emberY} r={4} color="#FFE3A3" opacity={emberO} />
      <Path path={ellipse(140, 498, 90, 8)} color="#0B0F1E" opacity={0.35} />
    </SceneView>
  );
}

export const level3: LevelDef = {
  id: 3,
  chapter: 1,
  title: { en: 'Dark Lantern', hi: 'बुझी लालटेन' },
  prompt: { en: 'Light the lantern.', hi: 'लालटेन जलाओ।' },
  hints: [
    'No matches, no lighter… but the ground has something older.',
    'Flint makes sparks. Strike one stone against the other, hard.',
    'Drag one stone and smash it into the other three times. A spark stays glowing: drag it into the lantern. (Touch only.)',
  ],
  answer: 'Strike the flints three times, drag the ember into the lantern.',
  capabilities: ['drag'],
  wrongLines: [
    'It wants fire, not fingers.',
    'Tapping glass rarely starts a flame.',
    'The lantern sighs. Still dark.',
    'Nice try. Lanterns are not touch-activated.',
  ],
  idle: 'The lantern sways on its hook; the ember, once made, bobs and flickers.',
  flourish: 'The flame catches, warm light floods the night and sparks drift up.',
  Content: DarkLantern,
};
