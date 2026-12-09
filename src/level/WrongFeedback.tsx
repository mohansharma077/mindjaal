import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { colors, radius, spring } from '../theme';
import { AppText } from '../ui/AppText';

export interface WrongFeedbackHandle {
  ripple(x: number, y: number): void;
  say(message: string, tone: 'wrong' | 'whisper'): void;
}

interface Ripple {
  id: number;
  x: number;
  y: number;
}

/**
 * Rose ripples from the touch point plus a witty line that glides in at the
 * top of the scene. Lives inside the scene container, so coordinates match.
 */
export const WrongFeedback = forwardRef<WrongFeedbackHandle, { reducedMotion: boolean }>(function WrongFeedback(
  { reducedMotion },
  ref,
) {
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [line, setLine] = useState<{ id: number; text: string; tone: 'wrong' | 'whisper' } | null>(null);
  const nextId = useRef(1);

  useImperativeHandle(ref, () => ({
    ripple(x, y) {
      const id = nextId.current++;
      setRipples((r) => [...r.slice(-3), { id, x, y }]);
      setTimeout(() => setRipples((r) => r.filter((it) => it.id !== id)), 900);
    },
    say(text, tone) {
      setLine({ id: nextId.current++, text, tone });
    },
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {!reducedMotion && ripples.map((r) => <RippleView key={r.id} x={r.x} y={r.y} />)}
      {line && <Quip key={line.id} text={line.text} tone={line.tone} onDone={() => setLine((l) => (l?.id === line.id ? null : l))} />}
    </View>
  );
});

function RippleView({ x, y }: { x: number; y: number }) {
  const p = useSharedValue(0);
  React.useEffect(() => {
    p.value = withTiming(1, { duration: 800, easing: Easing.out(Easing.cubic) });
  }, [p]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.85 * (1 - p.value),
    transform: [{ scale: 0.2 + p.value * 1.6 }],
  }));
  return <Animated.View style={[styles.ripple, { left: x - 50, top: y - 50 }, style]} />;
}

function Quip({ text, tone, onDone }: { text: string; tone: 'wrong' | 'whisper'; onDone(): void }) {
  const y = useSharedValue(-16);
  const o = useSharedValue(0);
  React.useEffect(() => {
    y.value = withSpring(0, spring);
    o.value = withSequence(withTiming(1, { duration: 180 }), withDelay(2400, withTiming(0, { duration: 350 })));
    const t = setTimeout(onDone, 3000);
    return () => clearTimeout(t);
  }, [o, y, onDone]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: y.value }] }));
  return (
    <Animated.View
      exiting={FadeOut}
      style={[styles.quip, tone === 'wrong' ? styles.quipWrong : styles.quipWhisper, style]}
      accessibilityLiveRegion="polite"
    >
      <AppText variant="bodyStrong" center color={tone === 'wrong' ? colors.mist : colors.mistDim}>
        {text}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ripple: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: colors.rose,
    backgroundColor: 'rgba(255,107,139,0.12)',
  },
  quip: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    maxWidth: '88%',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.lg,
  },
  quipWrong: { backgroundColor: 'rgba(42,22,40,0.92)', borderWidth: 1, borderColor: 'rgba(255,107,139,0.45)' },
  quipWhisper: { backgroundColor: 'rgba(22,27,51,0.9)', borderWidth: 1, borderColor: colors.line },
});
