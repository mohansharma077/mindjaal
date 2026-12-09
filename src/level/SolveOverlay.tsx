import { BlurMask, Canvas, Group, Path, Rect, Skia } from '@shopify/react-native-skia';
import React, { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useParticles, useSceneClock } from '../engine/scene';
import { useT } from '../i18n';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import type { SolveOutcome } from '../state/store';
import { colors, radius, spring } from '../theme';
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

/**
 * The shared solve moment: the scene freezes, a golden thread pulls taut,
 * its knot untangles in a burst of light with a rising chime and a haptic
 * crescendo, then the Solved card glides up.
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

  useEffect(() => {
    const release = () => {
      playSfx('chime');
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        <AppText variant="body" color={colors.mistDim}>
          {triesText}
        </AppText>
        {outcome.earned > 0 && (
          <View style={styles.earned}>
            <Icon name="spool" size={16} color={colors.gold} />
            <AppText variant="bodyStrong" color={colors.gold}>
              {t('earned', { n: outcome.earned })}
            </AppText>
          </View>
        )}
        <View style={styles.actions} pointerEvents={cardVisible || !reducedMotion ? 'auto' : 'none'}>
          <Button label={t('share')} kind="ghost" onPress={onShare} style={styles.half} />
          <Button label={hasNext ? t('next') : t('map')} onPress={hasNext ? onNext : onMap} style={styles.half} />
        </View>
        {hasNext && (
          <Button label={t('map')} kind="ghost" onPress={onMap} style={styles.mapBtn} />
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
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  buddy: { position: 'absolute', top: -92, left: 0, right: 0, alignItems: 'center' },
  earned: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 14, alignSelf: 'stretch' },
  half: { flex: 1 },
  mapBtn: { alignSelf: 'stretch', minHeight: 44, borderWidth: 0 },
});
