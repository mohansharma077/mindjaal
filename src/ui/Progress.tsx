import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withTiming, Easing } from 'react-native-reanimated';
import { useGame } from '../state/store';
import { colors, radius } from '../theme';
import { AppText } from './AppText';

interface RingProps {
  /** 0..1 */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  /** Text in the middle (e.g. "3/10"). */
  label?: string;
  caption?: string;
  delay?: number;
}

/** A circular progress ring that sweeps in from zero. */
export function ProgressRing({ value, size = 64, stroke = 6, color = colors.gold, track = 'rgba(255,255,255,0.08)', label, caption, delay = 200 }: RingProps) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const p = useSharedValue(reduced ? value : 0);
  useEffect(() => {
    p.set(reduced ? value : withDelay(delay, withTiming(value, { duration: 900, easing: Easing.out(Easing.cubic) })));
  }, [value, reduced, delay, p]);
  const r = (size - stroke) / 2;
  const circle = useMemo(() => {
    const b = Skia.PathBuilder.Make();
    b.addCircle(size / 2, size / 2, r);
    return b.detach();
  }, [size, r]);
  const arc = useMemo(() => {
    // start at 12 o'clock
    const b = Skia.PathBuilder.Make();
    b.addArc({ x: stroke / 2, y: stroke / 2, width: size - stroke, height: size - stroke }, -90, 359.9);
    return b.detach();
  }, [size, stroke]);
  const end = useDerivedValue(() => Math.max(0.0001, Math.min(1, p.value)));
  const arcO = useDerivedValue(() => (p.value > 0.004 ? 1 : 0)); // no stray cap dot at zero
  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path path={circle} color={track} style="stroke" strokeWidth={stroke} />
        <Path path={arc} color={color} style="stroke" strokeWidth={stroke} strokeCap="round" end={end} opacity={arcO} />
      </Canvas>
      {(label || caption) && (
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          {label ? (
            <AppText variant="title" style={{ fontSize: size * 0.26, lineHeight: size * 0.32 }}>
              {label}
            </AppText>
          ) : null}
          {caption ? (
            <AppText variant="label" color={colors.mistDim} style={styles.ringCaption}>
              {caption}
            </AppText>
          ) : null}
        </View>
      )}
    </View>
  );
}

interface BarProps {
  value: number;
  color?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
  delay?: number;
}

/** A slim rounded progress bar that fills in on mount. */
export function ProgressBar({ value, color = colors.gold, height = 6, style, delay = 250 }: BarProps) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const p = useSharedValue(reduced ? value : 0);
  useEffect(() => {
    p.set(reduced ? value : withDelay(delay, withTiming(value, { duration: 800, easing: Easing.out(Easing.cubic) })));
  }, [value, reduced, delay, p]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, p.value)) * 100}%` }));
  return (
    <View style={[styles.track, { height, borderRadius: height / 2 }, style]} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color }, fillStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  ringCaption: { fontSize: 9, letterSpacing: 1, marginTop: -2 },
  track: { backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', borderRadius: radius.pill },
});
