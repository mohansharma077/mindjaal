import { BlurMask, Canvas, Group, Path } from '@shopify/react-native-skia';
import { router } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { getLevel } from '../levels';
import { playSfx } from '../services/audio';
import { useGame } from '../state/store';
import { colors, fill } from '../theme';
import { AppText } from '../ui/AppText';
import { Logo } from '../ui/Logo';
import { useT } from '../i18n';

/**
 * Splash: golden threads weave across the night and draw together into the
 * MindJaal wordmark. Under 1.5 s, skippable with a tap.
 */
export default function Splash() {
  const { width: w, height: h } = useWindowDimensions();
  const { t } = useT();
  const reduced = useGame((s) => s.settings.reducedMotion);
  const weave = useSharedValue(reduced ? 1 : 0);
  const logo = useSharedValue(reduced ? 1 : 0);
  const left = useRef(false);

  const go = () => {
    if (left.current) return;
    left.current = true;
    const s = useGame.getState().session;
    // Resume a level the process was killed in the middle of.
    if (s && getLevel(s.levelId)) router.replace(`/level/${s.levelId}${s.daily ? '?daily=1' : ''}`);
    else router.replace('/home');
  };

  useEffect(() => {
    playSfx('whoosh', { volume: 0.5 });
    weave.value = withTiming(1, { duration: 800, easing: Easing.inOut(Easing.cubic) });
    logo.value = withDelay(600, withTiming(1, { duration: 450 }));
    const timer = setTimeout(go, reduced ? 500 : 1400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cx = w / 2;
  const cy = h / 2;
  // Threads that sweep in from the edges and converge on the centre.
  const threads = [
    `M -20 ${h * 0.2} Q ${cx * 0.6} ${cy * 0.4} ${cx} ${cy}`,
    `M ${w + 20} ${h * 0.15} Q ${cx * 1.5} ${cy * 0.6} ${cx} ${cy}`,
    `M -20 ${h * 0.8} Q ${cx * 0.5} ${cy * 1.5} ${cx} ${cy}`,
    `M ${w + 20} ${h * 0.85} Q ${cx * 1.4} ${cy * 1.4} ${cx} ${cy}`,
    `M ${cx * 0.3} -20 Q ${cx * 0.8} ${cy * 0.5} ${cx} ${cy}`,
    `M ${cx * 1.7} ${h + 20} Q ${cx * 1.2} ${cy * 1.5} ${cx} ${cy}`,
    `M -20 ${cy} Q ${cx * 0.5} ${cy * 0.9} ${cx} ${cy} Q ${cx * 1.5} ${cy * 1.1} ${w + 20} ${cy}`,
  ];

  const logoStyle = useAnimatedStyle(() => ({ opacity: logo.value, transform: [{ scale: 0.92 + 0.08 * logo.value }] }));
  const hintStyle = useAnimatedStyle(() => ({ opacity: logo.value * 0.6 }));

  return (
    <Pressable style={styles.root} onPress={go} accessibilityLabel={t('tapToSkip')}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Group>
          {threads.map((d, i) => (
            <Group key={i}>
              <Path path={d} color={colors.gold} style="stroke" strokeWidth={4} opacity={0.35} end={weave}>
                <BlurMask blur={6} style="normal" />
              </Path>
              <Path path={d} color={colors.gold} style="stroke" strokeWidth={1.3} end={weave} />
            </Group>
          ))}
        </Group>
      </Canvas>
      <View style={styles.center} pointerEvents="none">
        <Animated.View style={[styles.logoPlate, logoStyle]}>
          <Logo size={44} />
          <AppText variant="label" color={colors.mistDim} center style={styles.tagline}>
            {t('tagline')}
          </AppText>
        </Animated.View>
      </View>
      <Animated.View style={[styles.skip, hintStyle]} pointerEvents="none">
        <AppText variant="caption" color={colors.mistDim}>
          {t('tapToSkip')}
        </AppText>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  center: { ...fill, alignItems: 'center', justifyContent: 'center' },
  logoPlate: {
    alignItems: 'center',
    backgroundColor: colors.ink,
    paddingHorizontal: 26,
    paddingVertical: 16,
    borderRadius: 28,
    boxShadow: '0px 0px 60px rgba(242,193,78,0.28)',
  },
  tagline: { marginTop: 10 },
  skip: { position: 'absolute', bottom: 48, alignSelf: 'center' },
});
