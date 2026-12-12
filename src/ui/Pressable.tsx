import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import { colors, gradients, radius, shadows, springPress } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

const APressable = Animated.createAnimatedComponent(Pressable);

interface ScaleProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  /** Play the soft tap + haptic tick on press (default true). */
  feedback?: boolean;
  /** How far it squashes when pressed (default 0.96). */
  pressScale?: number;
  children?: React.ReactNode;
}

/** Pressable with a physical spring squash, a slight dim and the standard tap feedback. */
export function PressableScale({ style, feedback = true, pressScale = 0.96, onPressIn, onPressOut, onPress, disabled, children, ...rest }: ScaleProps) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: 0.86 + 0.14 * ((s.value - pressScale) / (1 - pressScale)) }));
  return (
    <APressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        s.set(withSpring(pressScale, springPress));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withSpring(1, springPress));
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

type Kind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'text';
type Size = 'lg' | 'md' | 'sm';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /** primary: gold, the one main action · secondary/ghost: glass outline · danger: rose · text: no box. */
  kind?: Kind;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  /** A ready-made icon element, or the name of one of ours. */
  icon?: React.ReactNode;
  iconName?: IconName;
  /** Icon after the label (e.g. a chevron). */
  trailing?: IconName;
  accessibilityHint?: string;
}

const HEIGHT: Record<Size, number> = { lg: 58, md: 50, sm: 40 };

export function Button({ label, onPress, kind = 'primary', size = 'lg', disabled, loading, style, icon, iconName, trailing, accessibilityHint }: ButtonProps) {
  const fg = kind === 'primary' ? colors.onGold : kind === 'danger' ? '#FFFFFF' : kind === 'text' ? colors.gold : colors.mist;
  const box: ViewStyle =
    kind === 'primary'
      ? ({ backgroundImage: gradients.gold, backgroundColor: colors.gold, boxShadow: disabled ? undefined : shadows.gold } as ViewStyle)
      : kind === 'danger'
        ? ({ backgroundImage: gradients.rose, backgroundColor: colors.rose } as ViewStyle)
        : kind === 'text'
          ? { backgroundColor: 'transparent' }
          : { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.strokeHi };
  const iconSize = size === 'sm' ? 15 : 18;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={[styles.btn, { minHeight: HEIGHT[size], paddingHorizontal: size === 'sm' ? 16 : 24 }, box, disabled && styles.disabled, style]}
    >
      {kind === 'primary' && <View style={styles.sheen} pointerEvents="none" />}
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {icon ?? (iconName ? <Icon name={iconName} size={iconSize} color={fg} strokeWidth={2.2} /> : null)}
            <AppText variant="bodyStrong" color={fg} style={size === 'sm' ? styles.smallLabel : kind === 'primary' ? styles.primaryLabel : undefined}>
              {label}
            </AppText>
            {trailing && <Icon name={trailing} size={iconSize} color={fg} strokeWidth={2.2} />}
          </>
        )}
      </View>
    </PressableScale>
  );
}

interface IconButtonProps {
  name: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  /** glass: round glass disc (default) · plain: icon only. */
  tone?: 'glass' | 'plain' | 'gold';
  size?: number;
  color?: string;
  badge?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A 44pt round icon button, the standard for top bars and toolbars. */
export function IconButton({ name, onPress, accessibilityLabel, tone = 'glass', size = 44, color, badge, style }: IconButtonProps) {
  const bg: ViewStyle =
    tone === 'glass'
      ? { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.stroke }
      : tone === 'gold'
        ? ({ backgroundImage: gradients.gold, backgroundColor: colors.gold, boxShadow: shadows.goldSoft } as ViewStyle)
        : {};
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      pressScale={0.9}
      style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }, bg, style]}
    >
      <Icon name={name} size={Math.round(size * 0.46)} color={color ?? (tone === 'gold' ? colors.onGold : colors.mist)} strokeWidth={2} />
      {badge && <View style={styles.badge} />}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // a soft highlight across the top half of gold buttons
  sheen: { position: 'absolute', left: 0, right: 0, top: 0, height: '50%', backgroundColor: 'rgba(255,255,255,0.14)' },
  disabled: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  primaryLabel: { fontSize: 17, letterSpacing: 0.1 },
  smallLabel: { fontSize: 14 },
  badge: { position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.rose, borderWidth: 1.5, borderColor: colors.ink },
});
