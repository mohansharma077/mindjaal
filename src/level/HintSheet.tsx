import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { HINT_COSTS, type HintTier } from '../game/economy';
import { useT, type UiKey } from '../i18n';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import { useGame } from '../state/store';
import { colors, gradients, radius, shadows, spring } from '../theme';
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

/** Three-tier hint dialog. Tiers unlock in order and cost 1 / 2 / 3 Threads. */
export function HintSheet({ levelId, hints, free, extra, onClose }: Props) {
  const { t } = useT();
  const revealed = useGame((s) => s.hints[String(levelId)] ?? 0);
  const threads = useGame((s) => s.threads);
  const revealHint = useGame((s) => s.revealHint);
  const [error, setError] = useState<string | null>(null);
  const y = useSharedValue(500);
  const fade = useSharedValue(0);

  useEffect(() => {
    y.set(withSpring(0, spring));
    fade.set(withTiming(1, { duration: 200 }));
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
        <View style={styles.grabber} />
        <View style={styles.header}>
          <View style={styles.flex}>
            <AppText variant="headline" accessibilityRole="header">
              {t('hints')}
            </AppText>
            <AppText variant="caption" color={colors.mistDim}>
              {t('hintsSub')}
            </AppText>
          </View>
          <View style={styles.balance} accessible accessibilityLabel={`${t('balance')}: ${threads} ${t('threads')}`}>
            <View style={styles.spoolDot}>
              <Icon name="spool" size={13} color={colors.onGold} strokeWidth={2.2} />
            </View>
            <AppText variant="bodyStrong" style={styles.num}>
              {threads}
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
                  <View style={[styles.tierNum, open && styles.tierNumOpen]}>
                    {open ? (
                      <Icon name="check" size={13} color={colors.onGold} strokeWidth={2.8} />
                    ) : (
                      <AppText variant="caption" color={next ? colors.gold : colors.mistFaint}>
                        {tier}
                      </AppText>
                    )}
                  </View>
                  <AppText variant="label" color={open ? colors.gold : next ? colors.mist : colors.mistDim} style={styles.flex}>
                    {t(tierLabels[tier - 1])}
                  </AppText>
                  {!open && (
                    <View style={styles.cost}>
                      <Icon name="spool" size={13} color={colors.mistDim} />
                      <AppText variant="caption" color={colors.mistDim}>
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
                    kind={next ? 'primary' : 'secondary'}
                    size="sm"
                    iconName={next ? 'sparkle' : 'lock'}
                    disabled={!next}
                    onPress={() => reveal(tier)}
                  />
                )}
              </View>
            );
          })}
        </ScrollView>
        {error && (
          <View style={styles.error} accessibilityLiveRegion="polite">
            <AppText variant="caption" color={colors.rose} center>
              {error}
            </AppText>
          </View>
        )}
        <Button label={t('close')} kind="secondary" size="md" onPress={onClose} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(4,6,14,0.72)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignSelf: 'center',
    backgroundColor: colors.indigo,
    backgroundImage: gradients.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.strokeHi,
    boxShadow: shadows.float,
    padding: 20,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 14,
  } as object,
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 4 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  balance: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingLeft: 4, paddingRight: 12, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.stroke },
  spoolDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  num: { fontVariant: ['tabular-nums'] },
  tier: { borderRadius: radius.md + 2, borderWidth: 1, borderColor: colors.stroke, backgroundColor: 'rgba(255,255,255,0.03)', padding: 14, gap: 12 },
  tierOpen: { borderColor: colors.goldSoft, backgroundColor: colors.goldWash },
  tierHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tierNum: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  tierNumOpen: { backgroundColor: colors.gold, borderColor: colors.gold },
  cost: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  error: { backgroundColor: colors.roseWash, borderRadius: radius.sm, paddingVertical: 8, paddingHorizontal: 12 },
});
