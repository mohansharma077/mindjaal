import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';
import { useGame } from '../state/store';
import { colors, fill, gradients, radius, shadows, springSoft } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

interface Props {
  title: string;
  body?: string;
  icon?: IconName;
  /** rose for destructive confirmations. */
  tone?: 'gold' | 'rose';
  onDismiss?: () => void;
  children?: React.ReactNode;
}

/** A centred modal card over a dimmed backdrop. Tapping outside dismisses it. */
export function Dialog({ title, body, icon, tone = 'gold', onDismiss, children }: Props) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const accent = tone === 'rose' ? colors.rose : colors.gold;
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={styles.modal} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onDismiss} accessible={false} />
      <Animated.View entering={reduced ? undefined : ZoomIn.springify().stiffness(springSoft.stiffness + 120).damping(18)} style={styles.dialog}>
        {icon && (
          <View style={[styles.iconRing, { borderColor: accent, backgroundColor: tone === 'rose' ? colors.roseWash : colors.goldWash }]}>
            <Icon name={icon} size={26} color={accent} strokeWidth={2.2} />
          </View>
        )}
        <AppText variant="headline" center accessibilityRole="header">
          {title}
        </AppText>
        {body ? (
          <AppText variant="body" center color={colors.mistDim}>
            {body}
          </AppText>
        ) : null}
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  modal: { ...fill, backgroundColor: 'rgba(4,6,14,0.78)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.indigo,
    backgroundImage: gradients.surface,
    borderRadius: radius.xl,
    padding: 24,
    paddingTop: 28,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.strokeHi,
    boxShadow: shadows.float,
    alignItems: 'stretch',
  },
  iconRing: { width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 4 },
});
