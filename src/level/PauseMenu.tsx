import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useT } from '../i18n';
import { colors, fill, gradients, radius, shadows, spring } from '../theme';
import { AppText } from '../ui/AppText';
import { Icon, type IconName } from '../ui/Icon';
import { Button, PressableScale } from '../ui/Pressable';

interface Props {
  onResume(): void;
  onRestart(): void;
  onMap(): void;
  onSettings(): void;
  /** Levels may render something into the pause menu (e.g. a window to the scene). */
  children?: React.ReactNode;
}

export function PauseMenu({ onResume, onRestart, onMap, onSettings, children }: Props) {
  const { t } = useT();
  const s = useSharedValue(0.92);
  const o = useSharedValue(0);
  useEffect(() => {
    s.set(withSpring(1, spring));
    o.set(withTiming(1, { duration: 180 }));
  }, [s, o]);
  const panel = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  const back = useAnimatedStyle(() => ({ opacity: o.value }));

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, back]} />
      {children}
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View style={[styles.panel, panel]}>
          <View style={styles.pauseRing}>
            <Icon name="pause" size={24} color={colors.gold} strokeWidth={2.4} />
          </View>
          <AppText variant="display" center accessibilityRole="header">
            {t('paused')}
          </AppText>
          <AppText variant="caption" center color={colors.mistDim} style={styles.sub}>
            {t('pausedSub')}
          </AppText>
          <Button label={t('resume')} iconName="play" onPress={onResume} />
          <View style={styles.grid}>
            <Tile icon="restart" label={t('restart')} onPress={onRestart} />
            <Tile icon="map" label={t('levelMap')} onPress={onMap} />
            <Tile icon="settings" label={t('settings')} onPress={onSettings} />
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

function Tile({ icon, label, onPress }: { icon: IconName; label: string; onPress(): void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.tile}>
      <Icon name={icon} size={22} color={colors.mist} strokeWidth={2} />
      <AppText variant="caption" center color={colors.mistDim} numberOfLines={2}>
        {label}
      </AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(4,6,14,0.82)' },
  center: { ...fill, alignItems: 'center', justifyContent: 'center', padding: 24 },
  panel: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.indigo,
    backgroundImage: gradients.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.strokeHi,
    boxShadow: shadows.float,
    padding: 24,
    gap: 12,
  } as object,
  pauseRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.goldSoft,
    backgroundColor: colors.goldWash,
  },
  sub: { marginTop: -6, marginBottom: 6 },
  grid: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    minHeight: 84,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.stroke,
  },
});
