import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeInDown, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dailyLevelId, dayKey, visibleStreak } from '../game/daily';
import { isLevelPlayable, nextLevel } from '../game/progression';
import { useT } from '../i18n';
import { availableLevelIds, getLevel } from '../levels';
import { solvedSet, useGame } from '../state/store';
import { colors, radius, spring } from '../theme';
import { AmbientNet } from '../ui/AmbientNet';
import { AppText } from '../ui/AppText';
import { Icon } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import { Button, PressableScale } from '../ui/Pressable';

export default function Home() {
  const insets = useSafeAreaInsets();
  const { t, pick } = useT();
  const solved = useGame((s) => s.solved);
  const dhaage = useGame((s) => s.dhaage);
  const streakState = useGame((s) => s.streak);
  const unlockAll = useGame((s) => s.debug.unlockAll);
  const name = useGame((s) => s.playerName);
  const touch = useSharedValue({ x: -999, y: -999, active: 0 });

  const set = solvedSet(solved);
  const next = nextLevel(set, availableLevelIds, unlockAll);
  const today = dayKey(new Date());
  const pool = availableLevelIds.filter((id) => isLevelPlayable(id, set, availableLevelIds, unlockAll));
  const dailyId = dailyLevelId(today, pool);
  const daily = dailyId !== null ? getLevel(dailyId) : undefined;
  const dailyDone = streakState.lastDay === today;
  const streak = visibleStreak(streakState, today);

  // Touching anywhere makes the background threads sway away from the finger.
  const sway = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => {
      touch.value = { x: e.absoluteX, y: e.absoluteY, active: 1 };
    })
    .onUpdate((e) => {
      touch.value = { x: e.absoluteX, y: e.absoluteY, active: 1 };
    })
    .onFinalize(() => {
      touch.value = { ...touch.value, active: 0 };
    });

  return (
    <GestureDetector gesture={sway}>
      <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}>
        <AmbientNet chapter={1} touch={touch} />
        <View style={styles.top}>
          <View style={styles.pill} accessible accessibilityLabel={`${dhaage} ${t('dhaage')}`}>
            <Icon name="spool" size={16} color={colors.gold} />
            <AppText variant="bodyStrong" latin>
              {dhaage}
            </AppText>
          </View>
          <View style={styles.row}>
            {__DEV__ && (
              <PressableScale style={styles.iconBtn} onPress={() => router.push('/debug')} accessibilityLabel="Debug menu">
                <AppText variant="label" latin color={colors.mistDim}>
                  DBG
                </AppText>
              </PressableScale>
            )}
            <PressableScale style={styles.iconBtn} onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel={t('settings')}>
              <Icon name="settings" size={22} />
            </PressableScale>
          </View>
        </View>

        <View style={styles.hero}>
          <Animated.View entering={FadeInDown.springify().stiffness(spring.stiffness).damping(spring.damping)}>
            <Logo size={46} />
          </Animated.View>
          {name ? (
            <AppText variant="body" color={colors.mistDim}>
              {name}
            </AppText>
          ) : null}
        </View>

        <Animated.View entering={FadeInDown.delay(120)} style={styles.bottom}>
          {daily && (
            <PressableScale
              style={styles.daily}
              onPress={() => router.push(`/level/${daily.id}?daily=1`)}
              accessibilityRole="button"
              accessibilityLabel={`${t('dailyTrap')}: ${pick(daily.title)}. ${streak} ${t('streak')}`}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <AppText variant="label" color={colors.gold}>
                  {t('dailyTrap')}
                </AppText>
                <AppText variant="title">{pick(daily.title)}</AppText>
                <AppText variant="caption" color={colors.mistDim}>
                  {dailyDone ? t('dailySolved') : t('dailyPlay')}
                </AppText>
              </View>
              <View style={styles.streak}>
                <Icon name="flame" size={22} color={streak > 0 ? colors.gold : colors.mistFaint} />
                <AppText variant="title" latin>
                  {streak}
                </AppText>
              </View>
            </PressableScale>
          )}
          <Button
            label={next !== null ? `${t('continue')} · ${t('level')} ${next}` : t('levelMap')}
            onPress={() => (next !== null ? router.push(`/level/${next}`) : router.push('/map'))}
            icon={<Icon name="play" size={16} color={colors.ink} />}
          />
          {next === null && (
            <AppText variant="caption" center color={colors.mistDim}>
              {t('allCaughtUp')}
            </AppText>
          )}
          <Button label={t('levelMap')} kind="ghost" onPress={() => router.push('/map')} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink, paddingHorizontal: 20 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(22,27,51,0.7)',
    borderWidth: 1,
    borderColor: colors.line,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  bottom: { gap: 12 },
  daily: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(22,27,51,0.82)',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    padding: 18,
    gap: 12,
    marginBottom: 6,
  },
  streak: { alignItems: 'center', gap: 2, minWidth: 44 },
});
