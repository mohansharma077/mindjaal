import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useT } from '../i18n';
import { colors, radius, spring, fill } from '../theme';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Pressable';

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
    s.value = withSpring(1, spring);
    o.value = withTiming(1, { duration: 180 });
  }, [s, o]);
  const panel = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  const back = useAnimatedStyle(() => ({ opacity: o.value }));

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, back]} />
      {children}
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View style={[styles.panel, panel]}>
          <AppText variant="display" center accessibilityRole="header">
            {t('paused')}
          </AppText>
          <Button label={t('resume')} onPress={onResume} />
          <Button label={t('restart')} kind="ghost" onPress={onRestart} />
          <Button label={t('levelMap')} kind="ghost" onPress={onMap} />
          <Button label={t('settings')} kind="ghost" onPress={onSettings} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(5,7,15,0.82)' },
  center: { ...fill, alignItems: 'center', justifyContent: 'center', padding: 24 },
  panel: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.indigo,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 24,
    gap: 12,
  },
});
