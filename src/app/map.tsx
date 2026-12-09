import { BlurMask, Canvas, Circle, DashPathEffect, Group, Path } from '@shopify/react-native-skia';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeOut,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withDecay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { centreOn, chapterCenter, clampCamera, KNOT, knotPosition, mapThreads, RING_R, WORLD } from '../game/mapLayout';
import { CHAPTER_COUNT, isChapterUnlocked, levelsInChapter, nextLevel, solvedInChapter, UNLOCK_THRESHOLD } from '../game/progression';
import { useT } from '../i18n';
import { availableLevelIds, chapters } from '../levels';
import { solvedSet, useGame } from '../state/store';
import { chapterHues, colors, radius, spring, type ChapterId } from '../theme';
import { AmbientNet } from '../ui/AmbientNet';
import { AppText } from '../ui/AppText';
import { Icon } from '../ui/Icon';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import { PressableScale } from '../ui/Pressable';

const MIN_S = 0.42;
const MAX_S = 2.2;
const HOME_S = 0.85;
const THREADS = mapThreads(CHAPTER_COUNT);
const KNOT_POS = Array.from({ length: CHAPTER_COUNT * 10 }, (_, i) => knotPosition(i + 1));

/**
 * The level map: a pannable, zoomable constellation-net. Each chapter is a
 * region (a ring of nine knots around its boss); solved knots glow, the next
 * one pulses, and threads between solved knots burn gold.
 */
export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { t, pick } = useT();
  const solvedRec = useGame((s) => s.solved);
  const unlockAll = useGame((s) => s.debug.unlockAll);
  const reduced = useGame((s) => s.settings.reducedMotion);
  const solved = useMemo(() => solvedSet(solvedRec), [solvedRec]);
  const next = nextLevel(solved, availableLevelIds, unlockAll);
  const focus = next ?? Math.max(1, ...solved);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [touched, setTouched] = useState(false);

  // camera: screen = t + s * world
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const sc = useSharedValue(1);
  const vw = useSharedValue(0);
  const vh = useSharedValue(0);
  const start = useSharedValue({ tx: 0, ty: 0, s: 1, wx: 0, wy: 0 });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    vw.set(width);
    vh.set(height);
    if (view.w === 0) {
      const c = centreOn(knotPosition(focus), HOME_S, width, height);
      sc.set(HOME_S);
      tx.set(c.tx);
      ty.set(c.ty);
    }
    setView({ w: width, h: height });
  };

  const recentre = () => {
    const c = centreOn(knotPosition(focus), HOME_S, vw.get(), vh.get());
    sc.set(withSpring(HOME_S, spring));
    tx.set(withSpring(c.tx, spring));
    ty.set(withSpring(c.ty, spring));
  };
  const markTouched = () => setTouched(true);

  const pan = Gesture.Pan()
    .maxPointers(1)
    .minDistance(8)
    .onStart(() => {
      start.value = { ...start.value, tx: tx.value, ty: ty.value };
      scheduleOnRN(markTouched);
    })
    .onUpdate((e) => {
      const c = clampCamera(start.value.tx + e.translationX, start.value.ty + e.translationY, sc.value, vw.value, vh.value);
      tx.value = c.tx;
      ty.value = c.ty;
    })
    .onEnd((e) => {
      const s = sc.value;
      const lo = clampCamera(-1e6, -1e6, s, vw.value, vh.value);
      const hi = clampCamera(1e6, 1e6, s, vw.value, vh.value);
      tx.value = withDecay({ velocity: e.velocityX, clamp: [lo.tx, hi.tx], deceleration: 0.996 });
      ty.value = withDecay({ velocity: e.velocityY, clamp: [lo.ty, hi.ty], deceleration: 0.996 });
    });

  const pinch = Gesture.Pinch()
    .onStart((e) => {
      start.value = { tx: tx.value, ty: ty.value, s: sc.value, wx: (e.focalX - tx.value) / sc.value, wy: (e.focalY - ty.value) / sc.value };
      scheduleOnRN(markTouched);
    })
    .onUpdate((e) => {
      const s = Math.min(MAX_S, Math.max(MIN_S, start.value.s * e.scale));
      // keep the world point under the fingers fixed (two-finger pan included)
      const c = clampCamera(e.focalX - start.value.wx * s, e.focalY - start.value.wy * s, s, vw.value, vh.value);
      sc.value = s;
      tx.value = c.tx;
      ty.value = c.ty;
    });

  // Knot taps are hit-tested in world space (the pan/pinch layer owns the touches).
  const playable = useMemo(
    () =>
      KNOT_POS.map((_, i) => {
        const id = i + 1;
        return availableLevelIds.includes(id) && isChapterUnlocked(Math.ceil(id / 10), solved, unlockAll) ? 1 : 0;
      }),
    [solved, unlockAll],
  );
  const playableSV = useSharedValue(playable);
  useEffect(() => playableSV.set(playable), [playable, playableSV]);
  const openLevel = (id: number) => {
    playSfx('pluck', { volume: 0.5 });
    haptics.tick();
    router.push(`/level/${id}`);
  };
  const lockedTap = () => haptics.lowTick();
  const tap = Gesture.Tap()
    .maxDuration(400)
    .onEnd((e) => {
      const wx = (e.x - tx.value) / sc.value;
      const wy = (e.y - ty.value) / sc.value;
      let best = -1;
      let bd = KNOT * 0.75;
      for (let i = 0; i < KNOT_POS.length; i++) {
        const d = Math.hypot(KNOT_POS[i].x - wx, KNOT_POS[i].y - wy);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best < 0) return;
      if (playableSV.value[best]) scheduleOnRN(openLevel, best + 1);
      else scheduleOnRN(lockedTap);
    });

  const gesture = Gesture.Simultaneous(pan, pinch, tap);

  const camera = useDerivedValue(() => [{ translateX: tx.value }, { translateY: ty.value }, { scale: sc.value }]);
  const worldStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: sc.value }],
  }));

  // net paths (world space), split into dim and lit
  const paths = useMemo(() => {
    let ring = '';
    let spoke = '';
    let bridge = '';
    let lit = '';
    let litBridge = '';
    for (const th of THREADS) {
      const a = knotPosition(th.a);
      const b = knotPosition(th.b);
      let seg: string;
      if (th.kind === 'ring') {
        // bow ring threads outward slightly
        const c = chapterCenter(Math.ceil(th.a / 10));
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const k = 1.12;
        seg = `M ${a.x} ${a.y} Q ${c.x + (mx - c.x) * k} ${c.y + (my - c.y) * k} ${b.x} ${b.y} `;
      } else if (th.kind === 'bridge') {
        const my = (a.y + b.y) / 2;
        seg = `M ${a.x} ${a.y} C ${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y} `;
      } else seg = `M ${a.x} ${a.y} L ${b.x} ${b.y} `;
      const isLit = solved.has(th.a) && solved.has(th.b);
      if (th.kind === 'ring') ring += seg;
      else if (th.kind === 'spoke') spoke += seg;
      else bridge += seg;
      if (isLit) {
        if (th.kind === 'bridge') litBridge += seg;
        else lit += seg;
      }
    }
    return { ring, spoke, bridge, lit, litBridge };
  }, [solved]);

  // the next knot pulses
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!reduced) pulse.set(withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [pulse, reduced]);
  const nextPos = next !== null ? knotPosition(next) : null;
  const pulseR = useDerivedValue(() => KNOT * 0.5 + 6 + pulse.value * 16);
  const pulseO = useDerivedValue(() => 0.55 * (1 - pulse.value));

  // dew shimmering along the net
  const clock = useSharedValue(0);
  useFrameCallback((f) => {
    if (reduced) return;
    clock.value += Math.min(50, f.timeSincePreviousFrame ?? 16) / 1000;
  });
  const dew = useDerivedValue(() => 0.55 + 0.25 * Math.sin(clock.value * 0.8));

  return (
    <View style={styles.root}>
      <AmbientNet chapter={next !== null ? (Math.ceil(next / 10) as ChapterId) : 1} intensity={0.45} />
      <View style={styles.stage} onLayout={onLayout}>
        {view.w > 0 && (
          <GestureDetector gesture={gesture}>
            <View style={StyleSheet.absoluteFill} collapsable={false}>
              <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
                <Group transform={camera}>
                  {chapters.map((ch) => {
                    const c = chapterCenter(ch.id);
                    const open = isChapterUnlocked(ch.id, solved, unlockAll);
                    return (
                      <Circle key={ch.id} cx={c.x} cy={c.y} r={RING_R + 70} color={chapterHues[ch.id as ChapterId].glow} opacity={open ? 0.1 : 0.03}>
                        <BlurMask blur={60} style="normal" />
                      </Circle>
                    );
                  })}
                  <Path path={paths.spoke} color={colors.mistFaint} style="stroke" strokeWidth={0.8} opacity={0.5} />
                  <Group opacity={dew}>
                    <Path path={paths.ring} color={colors.mistFaint} style="stroke" strokeWidth={1.3} />
                  </Group>
                  <Path path={paths.bridge} color={colors.mistFaint} style="stroke" strokeWidth={1.2}>
                    <DashPathEffect intervals={[6, 8]} />
                  </Path>
                  {paths.lit !== '' && (
                    <>
                      <Path path={paths.lit} color={colors.gold} style="stroke" strokeWidth={5} opacity={0.35}>
                        <BlurMask blur={6} style="normal" />
                      </Path>
                      <Path path={paths.lit} color={colors.gold} style="stroke" strokeWidth={1.8} />
                    </>
                  )}
                  {paths.litBridge !== '' && <Path path={paths.litBridge} color={colors.gold} style="stroke" strokeWidth={1.8} opacity={0.8} />}
                  {[...solved].map((id) => {
                    const p = knotPosition(id);
                    return (
                      <Circle key={id} cx={p.x} cy={p.y} r={30} color={colors.gold} opacity={0.22}>
                        <BlurMask blur={14} style="normal" />
                      </Circle>
                    );
                  })}
                  {nextPos && <Circle cx={nextPos.x} cy={nextPos.y} r={pulseR} color={colors.gold} style="stroke" strokeWidth={2} opacity={pulseO} />}
                </Group>
              </Canvas>

              <Animated.View style={[styles.world, worldStyle]} pointerEvents="box-none">
                {chapters.map((ch) => {
                  const unlocked = isChapterUnlocked(ch.id, solved, unlockAll);
                  const count = solvedInChapter(ch.id, solved);
                  const c = chapterCenter(ch.id);
                  const hue = chapterHues[ch.id as ChapterId].glow;
                  return (
                    <React.Fragment key={ch.id}>
                      <View style={[styles.chapterLabel, { left: c.x - 110, top: c.y - RING_R - 108 }]} pointerEvents="none">
                        <AppText variant="label" center color={unlocked ? hue : colors.mistFaint}>
                          {t('chapter')} {ch.id} · {pick(ch.subtitle)}
                        </AppText>
                        <AppText variant="display" center color={unlocked ? colors.mist : colors.mistFaint}>
                          {pick(ch.name)}
                        </AppText>
                        <AppText variant="caption" center color={colors.mistDim}>
                          {unlocked ? `${count} / 10 · ${pick(ch.theme)}` : t('locked')}
                        </AppText>
                      </View>
                      {levelsInChapter(ch.id).map((id) => {
                        const p = knotPosition(id);
                        const exists = availableLevelIds.includes(id);
                        const isSolved = solved.has(id);
                        const state: NodeState = !unlocked ? 'locked' : !exists ? 'unwoven' : isSolved ? 'solved' : id === next ? 'next' : 'open';
                        return (
                          <KnotNode
                            key={id}
                            id={id}
                            boss={id % 10 === 0}
                            state={state}
                            x={p.x}
                            y={p.y}
                            label={`${t('level')} ${id}${state === 'solved' ? `, ${t('solved')}` : state === 'locked' ? `, ${t('locked')}` : state === 'unwoven' ? `, ${t('comingSoon')}` : ''}`}
                          />
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </Animated.View>
            </View>
          </GestureDetector>
        )}
      </View>

      <View style={[styles.header, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
        <PressableScale style={styles.iconBtn} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} accessibilityRole="button" accessibilityLabel={t('back')}>
          <Icon name="back" size={22} />
        </PressableScale>
        <AppText variant="title" accessibilityRole="header">
          {t('levelMap')}
        </AppText>
        <PressableScale style={styles.iconBtn} onPress={recentre} accessibilityRole="button" accessibilityLabel={t('mapRecenter')}>
          <View style={styles.target}>
            <View style={styles.targetDot} />
          </View>
        </PressableScale>
      </View>

      {!touched && (
        <Animated.View exiting={FadeOut} style={[styles.helpWrap, { bottom: insets.bottom + 20 }]} pointerEvents="none">
          <AppText variant="caption" center color={colors.mistDim}>
            {t('mapHelp')} · {`${UNLOCK_THRESHOLD} / 10 → ${t('chapter')} +1`}
          </AppText>
        </Animated.View>
      )}
    </View>
  );
}

type NodeState = 'locked' | 'unwoven' | 'open' | 'next' | 'solved';

/** View-drawn lock: the map shows up to 40 of these, too many for one Skia canvas each. */
function LockGlyph() {
  return (
    <View style={styles.lock} accessible={false}>
      <View style={styles.lockShackle} />
      <View style={styles.lockBody} />
    </View>
  );
}

function KnotNode({ id, boss, state, x, y, label }: { id: number; boss: boolean; state: NodeState; x: number; y: number; label: string }) {
  const playable = state === 'open' || state === 'next' || state === 'solved';
  const size = boss ? KNOT + 10 : KNOT;
  const bg = state === 'solved' ? colors.gold : state === 'next' ? colors.indigoHi : 'rgba(22,27,51,0.92)';
  const border = state === 'solved' || state === 'next' ? colors.gold : state === 'open' ? colors.goldSoft : colors.line;
  const fg = state === 'solved' ? colors.ink : playable ? colors.mist : colors.mistFaint;
  return (
    <View style={[styles.nodeWrap, { left: x - size / 2, top: y - size / 2, width: size, height: size }]}>
      {/* Visual + accessible: sighted taps are hit-tested by the map gesture; TalkBack activates here. */}
      <View
        pointerEvents="none"
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !playable }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => playable && router.push(`/level/${id}`)}
        style={[styles.node, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, borderColor: border, borderWidth: boss ? 2.5 : 1.5 }]}
      >
        {state === 'locked' ? (
          <LockGlyph />
        ) : (
          <AppText variant="bodyStrong" latin color={fg}>
            {id}
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  stage: { flex: 1 },
  world: { position: 'absolute', left: 0, top: 0, width: WORLD.w, height: WORLD.h, transformOrigin: 'left top' },
  header: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingBottom: 4,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  target: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.6, borderColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  targetDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold },
  chapterLabel: {
    position: 'absolute',
    width: 220,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: 'rgba(11,15,30,0.55)',
    gap: 1,
  },
  helpWrap: { position: 'absolute', left: 24, right: 24 },
  nodeWrap: { position: 'absolute' },
  node: { alignItems: 'center', justifyContent: 'center' },
  lock: { width: 14, height: 16, alignItems: 'center' },
  lockShackle: { width: 9, height: 8, borderWidth: 1.6, borderBottomWidth: 0, borderColor: colors.mistFaint, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  lockBody: { width: 14, height: 9, borderRadius: 2, borderWidth: 1.6, borderColor: colors.mistFaint },
});
