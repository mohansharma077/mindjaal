import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { colors, shadows, spring } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './Pressable';

interface Props {
  label: string;
  description?: string;
  icon?: IconName;
  value: boolean;
  onChange: (v: boolean) => void;
}

const W = 52;
const H = 32;
const KNOB = 26;

/** A whole settings row that toggles: icon tile, label + description, and a springy switch. */
export function ToggleRow({ label, description, icon, value, onChange }: Props) {
  const p = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    p.set(withSpring(value ? 1 : 0, spring));
  }, [value, p]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(p.value, [0, 1], ['rgba(255,255,255,0.1)', colors.gold]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: 3 + p.value * (W - KNOB - 6) }] }));
  return (
    <PressableScale
      onPress={() => onChange(!value)}
      pressScale={0.98}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value }}
      style={styles.row}
    >
      {icon && (
        <View style={[styles.iconTile, value && styles.iconTileOn]}>
          <Icon name={icon} size={18} color={value ? colors.gold : colors.mistDim} strokeWidth={2} />
        </View>
      )}
      <View style={styles.text}>
        <AppText variant="bodyStrong">{label}</AppText>
        {description ? (
          <AppText variant="caption" color={colors.mistDim}>
            {description}
          </AppText>
        ) : null}
      </View>
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 8 },
  iconTile: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.05)' },
  iconTileOn: { backgroundColor: colors.goldWash },
  text: { flex: 1, gap: 1 },
  track: { width: W, height: H, borderRadius: H / 2, justifyContent: 'center' },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#FFFFFF', boxShadow: shadows.soft },
});

