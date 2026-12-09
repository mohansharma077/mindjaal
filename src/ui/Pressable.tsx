import React from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import { colors, radius, spring } from '../theme';
import { AppText } from './AppText';

const APressable = Animated.createAnimatedComponent(Pressable);

interface ScaleProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  /** Play the thread pluck + tick on press (default true). */
  feedback?: boolean;
  children?: React.ReactNode;
}

/** Pressable with a physical spring squash and the standard tap feedback. */
export function PressableScale({ style, feedback = true, onPressIn, onPressOut, onPress, children, ...rest }: ScaleProps) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APressable
      {...rest}
      onPressIn={(e) => {
        s.set(withSpring(0.94, spring));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withSpring(1, spring));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (feedback) {
          haptics.tick();
          playSfx('tick', { volume: 0.5 });
        }
        onPress?.(e);
      }}
      style={[style, anim]}
    >
      {children}
    </APressable>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: React.ReactNode;
  accessibilityHint?: string;
}

export function Button({ label, onPress, kind = 'primary', disabled, style, icon, accessibilityHint }: ButtonProps) {
  const bg = kind === 'primary' ? colors.gold : kind === 'danger' ? colors.rose : 'transparent';
  const fg = kind === 'ghost' ? colors.mist : colors.ink;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={[
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.4 : 1 },
        kind === 'ghost' && styles.ghost,
        style,
      ]}
    >
      <View style={styles.row}>
        {icon}
        <AppText variant="bodyStrong" color={fg}>
          {label}
        </AppText>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: 54,
    paddingHorizontal: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghost: { borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
