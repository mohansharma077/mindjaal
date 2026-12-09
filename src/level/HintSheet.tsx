import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { HINT_COSTS, type HintTier } from '../game/economy';
import { useT, type UiKey } from '../i18n';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import { useGame } from '../state/store';
import { colors, radius, spring } from '../theme';
import { AppText } from '../ui/AppText';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Pressable';

interface Props {
  levelId: number;
  hints: [string, string, string];
  free: boolean;
  extra: React.ReactNode | null;
  onClose(): void;
}

const tierLabels: UiKey[] = ['hintTier1', 'hintTier2', 'hintTier3'];

/** Three-tier hint dialog. Tiers unlock in order and cost 1 / 2 / 3 Dhaage. */
export function HintSheet({ levelId, hints, free, extra, onClose }: Props) {
  const { t } = useT();
  const revealed = useGame((s) => s.hints[String(levelId)] ?? 0);
  const dhaage = useGame((s) => s.dhaage);
  const revealHint = useGame((s) => s.revealHint);
  const [error, setError] = useState<string | null>(null);
  const y = useSharedValue(500);
  const fade = useSharedValue(0);

  useEffect(() => {
    y.value = withSpring(0, spring);
    fade.value = withTiming(1, { duration: 200 });
    playSfx('whoosh', { volume: 0.5 });
  }, [y, fade]);

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const backdrop = useAnimatedStyle(() => ({ opacity: fade.value }));

  const reveal = (tier: HintTier) => {
    const r = revealHint(levelId, tier, free);
    if (r.ok) {
      setError(null);
      haptics.click();
      playSfx('pluck', { volume: 0.7 });
    } else {
      haptics.thud();
      setError(r.reason === 'insufficient' ? t('notEnough') : r.reason === 'locked' ? t('unlockPrev') : null);
    }
  };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdrop]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('close')} />
      </Animated.View>
      <Animated.View style={[styles.sheet, sheet]}>
        <View style={styles.header}>
          <AppText variant="title" accessibilityRole="header">
            {t('hints')}
          </AppText>
          <View style={styles.balance}>
            <Icon name="spool" size={16} color={colors.gold} />
            <AppText variant="bodyStrong" latin color={colors.gold}>
              {dhaage}
            </AppText>
          </View>
        </View>
        {extra}
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10 }}>
          {([1, 2, 3] as HintTier[]).map((tier) => {
            const open = tier <= revealed;
            const next = tier === revealed + 1;
            const cost = free ? 0 : HINT_COSTS[tier - 1];
            return (
              <View key={tier} style={[styles.tier, open && styles.tierOpen]}>
                <View style={styles.tierHead}>
                  <AppText variant="label" color={open ? colors.gold : colors.mistDim}>
                    {t(tierLabels[tier - 1])}
                  </AppText>
                  {!open && (
                    <View style={styles.cost}>
                      <Icon name="spool" size={13} color={colors.mistDim} />
                      <AppText variant="caption" latin color={colors.mistDim}>
                        {cost}
                      </AppText>
                    </View>
                  )}
                </View>
                {open ? (
                  <AppText variant="body">{hints[tier - 1]}</AppText>
                ) : (
                  <Button
                    label={`${t('reveal')} · ${cost}`}
                    kind={next ? 'primary' : 'ghost'}
                    disabled={!next}
                    onPress={() => reveal(tier)}
                    style={styles.revealBtn}
                  />
                )}
              </View>
            );
          })}
        </ScrollView>
        {error && (
          <AppText variant="caption" color={colors.rose} center>
            {error}
          </AppText>
        )}
        <Button label={t('close')} kind="ghost" onPress={onClose} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(5,7,15,0.7)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.indigo,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.goldSoft,
    padding: 20,
    paddingBottom: 32,
    gap: 14,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  balance: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tier: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 10 },
  tierOpen: { borderColor: colors.goldSoft, backgroundColor: 'rgba(242,193,78,0.06)' },
  tierHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cost: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  revealBtn: { minHeight: 42 },
});
