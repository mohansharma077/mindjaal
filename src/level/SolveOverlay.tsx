import { BlurMask, Canvas, Circle, Group, Path, Rect, Skia } from '@shopify/react-native-skia';
import React, { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useParticles, useSceneClock } from '../engine/scene';
import { rand01, starsForTries } from '../game/rating';
import { useT } from '../i18n';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import type { SolveOutcome } from '../state/store';
import { colors, gradients, radius, shadows, spring } from '../theme';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Pressable';
import { Icon } from '../ui/Icon';
import { Spindle } from '../ui/Spindle';

interface Props {
  title: string;
  tries: number;
  outcome: SolveOutcome;
  reducedMotion: boolean;
  onNext(): void;
  onMap(): void;
  onShare(): void;
  hasNext: boolean;
}

const CONFETTI = ['#F2C14E', '#7BE0C3', '#F28CA8', '#8FB8FF'];
const PER_COLOR = 18;

/**
 * The shared solve moment: the scene freezes, a golden thread pulls taut,
 * its knot untangles in a flash of light, a shockwave and a shower of
 * confetti with a rising chime and a haptic crescendo. Then the Solved card
 * glides up, Spindle drops in cheering, stars stamp on one by one and the
 * Threads you earned count up.
 */
export function SolveOverlay({ title, tries, outcome, reducedMotion, onNext, onMap, onShare, hasNext }: Props) {
  const { t } = useT();
  const { width: w, height: h } = useWindowDimensions();
  const clock = useSceneClock();
  const sparks = useParticles(clock);
  const mint = useParticles(clock);
  const dim = useSharedValue(0);
  const taut = useSharedValue(reducedMotion ? 1 : 0);
  const untie = useSharedValue(reducedMotion ? 1 : 0);
  const card = useSharedValue(reducedMotion ? 0 : 420);
  const buddyDrop = useSharedValue(reducedMotion ? 1 : 0);
  const [cardVisible, setCardVisible] = useState(reducedMotion);
  const cy = h * 0.4;
  const released = useSharedValue(-1); // clock time of the burst
  const stars = starsForTries(tries);
  const star0 = useSharedValue(reducedMotion ? 1 : 0);
  const star1 = useSharedValue(reducedMotion ? 1 : 0);
  const star2 = useSharedValue(reducedMotion ? 1 : 0);
  const [shownEarned, setShownEarned] = useState(reducedMotion ? outcome.earned : 0);

  useEffect(() => {
    const release = () => {
      released.set(clock.get());
      playSfx('chime');
      playSfx('spark', { volume: 0.7 });
      haptics.crescendo();
      sparks.burst(w / 2, cy, { count: 60, speed: 260, life: 1.3, size: 3.2, gravity: 60 });
      mint.burst(w / 2, cy, { count: 34, speed: 170, life: 1.1, size: 2.6 });
    };
    dim.value = withTiming(1, { duration: 300 });
    if (reducedMotion) {
      playSfx('chime');
      haptics.crescendo();
      return;
    }
    playSfx('hum', { volume: 0.5 });
    taut.value = withTiming(1, { duration: 520, easing: Easing.inOut(Easing.cubic) }, (done) => {
      if (!done) return;
      scheduleOnRN(release);
      untie.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.back(1.4)) }, (fin) => {
        if (fin) scheduleOnRN(setCardVisible, true);
      });
    });
    card.value = withDelay(1250, withSpring(0, spring));
    buddyDrop.value = withDelay(1500, withSpring(1, { damping: 9, stiffness: 120 }));

    // stars stamp on one by one, each a note higher; unearned slots stay as outlines
    const timers: ReturnType<typeof setTimeout>[] = [];
    const STAR_AT = 1750;
    const starScale = [star0, star1, star2];
    for (let i = 0; i < 3; i++) {
      const earned = i < stars;
      starScale[i].set(withDelay(STAR_AT + i * 260, earned ? withSequence(withSpring(1.35, { damping: 6, stiffness: 260 }), withSpring(1, { damping: 8 })) : withTiming(1, { duration: 200 })));
      if (earned) {
        timers.push(
          setTimeout(() => {
            playSfx((['star1', 'star2', 'star3'] as const)[i]);
            haptics.tick();
          }, STAR_AT + i * 260 + 60),
        );
      }
    }
    // then the Threads count up
    const COUNT_AT = STAR_AT + 3 * 260 + 150;
    for (let n = 1; n <= outcome.earned; n++) {
      timers.push(
        setTimeout(() => {
          setShownEarned(n);
          playSfx('coin', { volume: 0.8, rate: Math.min(1.5, 1 + (n - 1) * 0.06) });
        }, COUNT_AT + (n - 1) * 140),
      );
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // light: a flash and two shockwave rings from the knot
  const age = useDerivedValue(() => (released.value < 0 ? -1 : clock.value - released.value));
  const flashO = useDerivedValue(() => (age.value < 0 ? 0 : Math.max(0, 0.42 - age.value * 1.3)));
  const ring1 = useDerivedValue(() => Math.max(0, age.value) * 950);
  const ring1O = useDerivedValue(() => (age.value < 0 ? 0 : Math.max(0, 1 - age.value / 0.75) * 0.85));
  const ring2 = useDerivedValue(() => Math.max(0, age.value - 0.14) * 700);
  const ring2O = useDerivedValue(() => (age.value < 0.14 ? 0 : Math.max(0, 1 - (age.value - 0.14) / 0.8) * 0.6));
  // confetti: deterministic from the clock, one path per colour
  const conf0 = useDerivedValue(() => confettiPath(0, age.value, w, h, cy));
  const conf1 = useDerivedValue(() => confettiPath(1, age.value, w, h, cy));
  const conf2 = useDerivedValue(() => confettiPath(2, age.value, w, h, cy));
  const conf3 = useDerivedValue(() => confettiPath(3, age.value, w, h, cy));
  const confetti = [conf0, conf1, conf2, conf3];
  const starT0 = useDerivedValue(() => [{ translateX: 26 }, { translateY: 24 }, { scale: star0.value }]);
  const starT1 = useDerivedValue(() => [{ translateX: 78 }, { translateY: 24 }, { scale: star1.value }]);
  const starT2 = useDerivedValue(() => [{ translateX: 130 }, { translateY: 24 }, { scale: star2.value }]);
  const starT = [starT0, starT1, starT2];

  const thread = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const amp = 26 * (1 - taut.value);
    const k = 1 - untie.value;
    const half = w / 2;
    const gap = 30 * k; // the thread meets the knot
    p.moveTo(-10, cy + amp * Math.sin(0));
    for (let x = -10; x <= half - gap; x += 8) p.lineTo(x, cy + amp * Math.sin(x * 0.03 + taut.value * 6));
    if (k <= 0.01) {
      p.lineTo(w + 10, cy);
    } else {
      // knot: a figure-eight that shrinks to nothing as it unties
      const r = 26 * k;
      p.cubicTo(half - r, cy - r * 1.6, half + r * 1.4, cy - r * 1.2, half, cy);
      p.cubicTo(half - r * 1.4, cy + r * 1.2, half + r, cy + r * 1.6, half + gap, cy);
      for (let x = half + gap; x <= w + 10; x += 8) p.lineTo(x, cy + amp * Math.sin(x * 0.03 + taut.value * 6));
    }
    return p.detach();
  });

  const dimOpacity = useDerivedValue(() => 0.6 * dim.value);
  const glow = useDerivedValue(() => 0.5 + 0.5 * untie.value);
  const cardStyle = useAnimatedStyle(() => ({ transform: [{ translateY: card.value }] }));

  const triesText = tries <= 1 ? t('triesOne') : t('tries', { n: tries });

  return (
    <View style={StyleSheet.absoluteFill}>
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Rect x={0} y={0} width={w} height={h} color={colors.ink} opacity={dimOpacity} />
        <Group opacity={glow}>
          <Path path={thread} color={colors.gold} style="stroke" strokeWidth={6} strokeCap="round">
            <BlurMask blur={8} style="normal" />
          </Path>
        </Group>
        <Path path={thread} color={colors.gold} style="stroke" strokeWidth={2.2} strokeCap="round" />
        <Path path={sparks.path} color={colors.gold}>
          <BlurMask blur={2} style="solid" />
        </Path>
        <Path path={mint.path} color={colors.mint} />
        {!reducedMotion && (
          <>
            <Rect x={0} y={0} width={w} height={h} color={colors.gold} opacity={flashO} />
            <Circle cx={w / 2} cy={cy} r={ring1} color={colors.gold} style="stroke" strokeWidth={5} opacity={ring1O}>
              <BlurMask blur={4} style="solid" />
            </Circle>
            <Circle cx={w / 2} cy={cy} r={ring2} color={colors.mint} style="stroke" strokeWidth={3} opacity={ring2O} />
            {CONFETTI.map((col, c) => (
              <Path key={col} path={confetti[c]} color={col} />
            ))}
          </>
        )}
      </Canvas>

      <Animated.View style={[styles.card, cardStyle]} accessibilityViewIsModal accessible={false}>
        {/* Spindle drops down her thread onto the card and cheers */}
        <View style={styles.buddy} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
          <Spindle size={84} wave={false} mood="cheer" drop={buddyDrop} />
        </View>
        <AppText variant="label" color={colors.mint}>
          {t('solved')}
        </AppText>
        <AppText variant="display" center accessibilityRole="header">
          {title}
        </AppText>
        <Canvas style={styles.stars} accessible accessibilityLabel={`${stars} of 3 stars`}>
          {[0, 1, 2].map((i) => (
            <Group key={i} transform={starT[i]}>
              {i < stars ? (
                <>
                  <Path path={STAR} color={colors.gold} opacity={0.55}>
                    <BlurMask blur={7} style="normal" />
                  </Path>
                  <Path path={STAR} color={colors.gold} />
                  <Path path={STAR_SHINE} color="#FFFFFF" opacity={0.55} />
                </>
              ) : (
                <Path path={STAR} color={colors.mistFaint} style="stroke" strokeWidth={2} strokeJoin="round" />
              )}
            </Group>
          ))}
        </Canvas>
        <AppText variant="body" color={colors.mistDim}>
          {triesText}
        </AppText>
        {outcome.earned > 0 && (
          <View style={styles.earned}>
            <Icon name="spool" size={16} color={colors.gold} strokeWidth={2} />
            <AppText variant="bodyStrong" color={colors.gold}>
              {t('earned', { n: shownEarned })}
            </AppText>
          </View>
        )}
        <View style={styles.actions} pointerEvents={cardVisible || !reducedMotion ? 'auto' : 'none'}>
          <Button label={t('share')} kind="secondary" iconName="share" onPress={onShare} style={styles.half} />
          <Button label={hasNext ? t('next') : t('map')} trailing={hasNext ? 'chevron' : undefined} iconName={hasNext ? undefined : 'map'} onPress={hasNext ? onNext : onMap} style={styles.half} />
        </View>
        {hasNext && (
          <Button label={t('map')} kind="text" size="sm" iconName="map" onPress={onMap} style={styles.mapBtn} />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    backgroundColor: colors.indigo,
    backgroundImage: gradients.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    boxShadow: shadows.float,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  } as object,
  buddy: { position: 'absolute', top: -92, left: 0, right: 0, alignItems: 'center' },
  stars: { width: 156, height: 48, marginVertical: 2 },
  earned: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, paddingVertical: 6, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.goldWash },
  actions: { flexDirection: 'row', gap: 12, marginTop: 14, alignSelf: 'stretch' },
  half: { flex: 1 },
  mapBtn: { alignSelf: 'stretch', minHeight: 44, borderWidth: 0 },
});

/** A five-point star centred on (0, 0), radius 18. */
const STAR = (() => {
  const b = Skia.PathBuilder.Make();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 7.6 : 18;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) b.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else b.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  b.close();
  return b.detach();
})();
const STAR_SHINE = 'M -4 -9 Q -1 -12 2 -9 Q -1 -7 -4 -9 Z';

/** Confetti of colour `c` at `a` seconds after the burst: tumbling paper rectangles. */
function confettiPath(c: number, a: number, w: number, h: number, cy: number) {
  'worklet';
  const b = Skia.PathBuilder.Make();
  if (a < 0 || a > 4) return b.detach();
  for (let i = 0; i < PER_COLOR; i++) {
    const k = c * 100 + i;
    const vx = (rand01(k) - 0.5) * 560;
    const vy = -(260 + rand01(k + 0.5) * 420);
    const x = w / 2 + vx * a + Math.sin(a * 6 + rand01(k + 0.2) * 6) * 14;
    const y = cy + vy * a + 0.5 * 560 * a * a;
    if (y > h + 20) continue;
    const rot = a * (rand01(k + 0.7) - 0.5) * 16;
    const hw = 4 + rand01(k + 0.9) * 2;
    const hh = 0.4 + 2.2 * Math.abs(Math.cos(a * 7 + k)); // flips as it tumbles
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    b.moveTo(x - hw * cs + hh * sn, y - hw * sn - hh * cs);
    b.lineTo(x + hw * cs + hh * sn, y + hw * sn - hh * cs);
    b.lineTo(x + hw * cs - hh * sn, y + hw * sn + hh * cs);
    b.lineTo(x - hw * cs - hh * sn, y - hw * sn + hh * cs);
    b.close();
  }
  return b.detach();
}
