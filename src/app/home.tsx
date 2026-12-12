import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeInDown, FadeInUp, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dailyLevelId, dayIndex, dayKey, visibleStreak } from '../game/daily';
import { chapterOf, isChapterUnlocked, isLevelPlayable, nextLevel, solvedInChapter, UNLOCK_THRESHOLD } from '../game/progression';
import type { SpindleMood } from '../game/spindleMood';
import { useT } from '../i18n';
import { availableLevelIds, chapters, getLevel } from '../levels';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import { solvedSet, useGame } from '../state/store';
import { chapterHues, colors, hexA, maxContentWidth, radius, shadows, springSoft, stagger, type ChapterId } from '../theme';
import { AmbientNet } from '../ui/AmbientNet';
import { AppText } from '../ui/AppText';
import { Icon, type IconName } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import { ProgressBar, ProgressRing } from '../ui/Progress';
import { Button, IconButton, PressableScale } from '../ui/Pressable';
import { Spindle } from '../ui/Spindle';
import { Surface } from '../ui/Surface';

/** Spindle's line of the day: original, short, a little cheeky. */
const SPINDLE_LINES = [
  'Every knot has a trick. Ready?',
  'Don’t pull harder. Pull smarter.',
  'Think sideways. Then sideways again.',
  'I wove something sneaky today.',
  'The obvious answer? Rarely.',
  'Read everything. Even the corners.',
  'Stuck? Poke it. Tilt it. Shake it.',
];

/**
 * Home: Spindle dangles into the top of the screen and greets you, then three
 * clear paths: continue your chapter, play today's trap, or explore the Net.
 * Your progress is always in view.
 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { t } = useT();
  const solved = useGame((s) => s.solved);
  const threads = useGame((s) => s.threads);
  const streakState = useGame((s) => s.streak);
  const unlockAll = useGame((s) => s.debug.unlockAll);
  const name = useGame((s) => s.playerName);
  const reduced = useGame((s) => s.settings.reducedMotion);
  const touch = useSharedValue({ x: -999, y: -999, active: 0 });
  const now = useNow();

  const set = useMemo(() => solvedSet(solved), [solved]);
  const next = nextLevel(set, availableLevelIds, unlockAll);
  const today = dayKey(now);
  const pool = availableLevelIds.filter((id) => isLevelPlayable(id, set, availableLevelIds, unlockAll));
  const dailyId = dailyLevelId(today, pool);
  const daily = dailyId !== null ? getLevel(dailyId) : undefined;
  const dailyDone = streakState.lastDay === today;
  const streak = visibleStreak(streakState, today);
  const firstTries = Object.values(solved).filter((r) => r.firstTry).length;

  const nextLevelDef = next !== null ? getLevel(next) : undefined;
  const nextChapter = (next !== null ? chapterOf(next) : chapterOf(Math.max(1, ...set))) as ChapterId;
  const chapterMeta = chapters.find((c) => c.id === nextChapter) ?? chapters[0];
  const chapterSolved = solvedInChapter(nextChapter, set);
  const resumingMidLevel = next !== null && chapterSolved > 0;

  const hour = now.getHours();
  const greeting = hour < 12 ? t('goodMorning') : hour < 18 ? t('goodAfternoon') : t('goodEvening');
  const line = SPINDLE_LINES[dayIndex(today) % SPINDLE_LINES.length];

  // Touching anywhere makes the background threads sway away from the finger.
  // A manual gesture never activates, so it watches touches without stealing scrolls.
  const sway = Gesture.Manual()
    .onTouchesDown((e) => {
      const p = e.allTouches[0];
      if (p) touch.value = { x: p.absoluteX, y: p.absoluteY, active: 1 };
    })
    .onTouchesMove((e) => {
      const p = e.allTouches[0];
      if (p) touch.value = { x: p.absoluteX, y: p.absoluteY, active: 1 };
    })
    .onTouchesUp(() => {
      touch.value = { ...touch.value, active: 0 };
    })
    .onTouchesCancelled(() => {
      touch.value = { ...touch.value, active: 0 };
    });

  const wide = width >= 900;
  const enter = (i: number) => (reduced ? undefined : FadeInDown.delay(120 + i * stagger).springify().stiffness(springSoft.stiffness).damping(springSoft.damping));

  const continueCard = (
    <Animated.View entering={enter(1)}>
      {next !== null && nextLevelDef ? (
        <Surface tone="chapter" chapter={nextChapter} style={styles.continueCard}>
          <View style={styles.continueTop}>
            <View style={styles.flex}>
              <AppText variant="label" color={chapterHues[nextChapter].glow}>
                {t('chapter')} {nextChapter} · {chapterMeta.name}
              </AppText>
              <AppText variant="display" style={styles.continueTitle} numberOfLines={2}>
                {nextLevelDef.title}
              </AppText>
              <AppText variant="caption" color={colors.mistDim}>
                {t('levelOf', { n: next })} · {chapterMeta.theme}
              </AppText>
            </View>
            <ProgressRing value={chapterSolved / 10} size={68} stroke={6} color={chapterHues[nextChapter].glow} label={`${chapterSolved}`} caption="/ 10" />
          </View>
          <Button
            label={resumingMidLevel ? t('continueLevel') : t('startLevel')}
            iconName="play"
            onPress={() => router.push(`/level/${next}`)}
            accessibilityHint={`${t('levelOf', { n: next })}, ${nextLevelDef.title}`}
          />
        </Surface>
      ) : (
        <Surface tone="gold" style={styles.continueCard}>
          <View style={styles.doneRow}>
            <View style={styles.doneBadge}>
              <Icon name="check" size={26} color={colors.onGold} strokeWidth={2.6} />
            </View>
            <View style={styles.flex}>
              <AppText variant="headline">{t('allKnotsTitle')}</AppText>
              <AppText variant="caption" color={colors.mistDim}>
                {t('allKnotsBody')}
              </AppText>
            </View>
          </View>
          <Button label={t('exploreNet')} iconName="map" onPress={() => router.push('/map')} />
        </Surface>
      )}
    </Animated.View>
  );

  const dailyCard = daily ? (
    <Animated.View entering={enter(2)}>
      <PressableScale
        onPress={() => router.push(`/level/${daily.id}?daily=1`)}
        accessibilityRole="button"
        accessibilityLabel={`${t('dailyTrap')}: ${daily.title}. ${dailyDone ? t('dailyDoneShort') : t('playToday')}. ${streak} ${t('streak')}`}
        pressScale={0.98}
      >
        <Surface tone={dailyDone ? 'glass' : 'gold'} style={styles.dailyCard}>
          <View style={[styles.flameBadge, streak > 0 && styles.flameBadgeLit]}>
            <Icon name="flame" size={22} color={streak > 0 ? colors.gold : colors.mistFaint} strokeWidth={2} />
            <AppText variant="bodyStrong" style={styles.flameNum} color={streak > 0 ? colors.mist : colors.mistFaint}>
              {streak}
            </AppText>
          </View>
          <View style={styles.flex}>
            <AppText variant="label" color={colors.gold}>
              {t('dailyTrap')}
            </AppText>
            <AppText variant="title" numberOfLines={1}>
              {daily.title}
            </AppText>
            <View style={styles.dailyMeta}>
              {dailyDone && <Icon name="check" size={13} color={colors.mint} strokeWidth={2.6} />}
              <AppText variant="caption" color={dailyDone ? colors.mint : colors.mistDim}>
                {dailyDone ? t('dailyDoneShort') : t('playToday')}
              </AppText>
              <AppText variant="caption" color={colors.mistFaint}>
                · {t('newTrapIn', { t: untilMidnight(now) })}
              </AppText>
            </View>
          </View>
          <Icon name="chevron" size={18} color={colors.mistDim} strokeWidth={2.2} />
        </Surface>
      </PressableScale>
    </Animated.View>
  ) : null;

  const stats = (
    <Animated.View entering={enter(3)} style={styles.statsRow}>
      <Stat icon="knot" value={`${set.size}`} total={`/${availableLevelIds.length}`} label={t('statUntied')} />
      <Stat icon="sparkle" value={`${firstTries}`} label={t('statFirstTry')} />
      <Stat icon="flame" value={t('days', { n: streak })} label={t('statStreak')} lit={streak > 0} />
    </Animated.View>
  );

  const chapterStrip = (
    <Animated.View entering={enter(4)} style={styles.section}>
      <View style={styles.sectionHead}>
        <AppText variant="label" color={colors.mistDim}>
          {t('levelMap')}
        </AppText>
        <Button label={t('seeMap')} kind="text" size="sm" trailing="chevron" onPress={() => router.push('/map')} style={styles.seeMap} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} decelerationRate="fast" snapToInterval={CHAPTER_W + 12}>
        {chapters.map((ch) => (
          <ChapterTile key={ch.id} id={ch.id as ChapterId} name={ch.name} theme={ch.theme} solvedSetIds={set} unlockAll={unlockAll} current={ch.id === nextChapter} />
        ))}
      </ScrollView>
    </Animated.View>
  );

  return (
    <GestureDetector gesture={sway}>
      <View style={styles.root}>
        <AmbientNet chapter={nextChapter} touch={touch} intensity={0.8} />
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 28 }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.column, wide && styles.columnWide]}>
            <TopBar threads={threads} />

            <View style={wide ? styles.wideRow : undefined}>
              <View style={wide ? styles.wideCol : styles.stack}>
                <Hero greeting={name ? `${greeting}, ${name}` : greeting} headline={next === null ? t('homeHeadlineDone') : t('homeHeadline')} line={line} reduced={reduced} />
                {continueCard}
              </View>
              <View style={wide ? [styles.wideCol, styles.wideRight] : styles.stack}>
                {dailyCard}
                {stats}
                {chapterStrip}
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </GestureDetector>
  );
}

/** Re-renders every 30 s so the greeting and the daily countdown stay true. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** "5h 12m" until local midnight, when the daily trap changes. */
function untilMidnight(now: Date): string {
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  const mins = Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function TopBar({ threads }: { threads: number }) {
  const { t } = useT();
  return (
    <View style={styles.topBar}>
      <Logo size={20} />
      <View style={styles.topRight}>
        <View style={styles.threadPill} accessible accessibilityLabel={`${threads} ${t('threads')}`}>
          <View style={styles.spoolDot}>
            <Icon name="spool" size={13} color={colors.onGold} strokeWidth={2.2} />
          </View>
          <AppText variant="bodyStrong" style={styles.pillNum}>
            {threads}
          </AppText>
        </View>
        {__DEV__ && <IconButton name="target" tone="plain" size={40} color={colors.mistFaint} accessibilityLabel="Debug menu" onPress={() => router.push('/debug')} />}
        <IconButton name="settings" accessibilityLabel={t('settings')} onPress={() => router.push('/settings')} />
      </View>
    </View>
  );
}

/** Spindle drops in on her thread and says her line; tap her and she cheers. */
function Hero({ greeting, headline, line, reduced }: { greeting: string; headline: string; line: string; reduced: boolean }) {
  const { t } = useT();
  const drop = useSharedValue(reduced ? 1 : 0);
  const [mood, setMood] = useState<SpindleMood>('calm');
  useEffect(() => {
    if (!reduced) drop.set(withSpring(1, { stiffness: 90, damping: 9 }));
  }, [drop, reduced]);
  useEffect(() => {
    if (mood === 'calm') return;
    const id = setTimeout(() => setMood('calm'), 1600);
    return () => clearTimeout(id);
  }, [mood]);
  const poke = () => {
    playSfx('pluck', { volume: 0.6, rate: 1.2 });
    haptics.tick();
    setMood((m) => (m === 'cheer' ? 'giggle' : 'cheer'));
  };
  return (
    <View style={styles.hero}>
      <View style={styles.heroText}>
        <Animated.View entering={reduced ? undefined : FadeInDown.delay(60).springify()}>
          <AppText variant="label" color={colors.gold}>
            {greeting}
          </AppText>
          <AppText variant="hero" style={styles.headline}>
            {headline}
          </AppText>
        </Animated.View>
        <Animated.View entering={reduced ? undefined : FadeInUp.delay(700).springify()} style={styles.bubble}>
          <View style={styles.bubbleTail} />
          <AppText variant="caption" color={colors.mist}>
            {line}
          </AppText>
        </Animated.View>
      </View>
      <PressableScale onPress={poke} feedback={false} pressScale={0.92} accessibilityRole="button" accessibilityLabel={t('spindleTap')} style={styles.spindleWrap}>
        <Spindle size={112} drop={drop} mood={mood} wave={mood === 'calm'} />
      </PressableScale>
    </View>
  );
}

function Stat({ icon, value, total, label, lit = true }: { icon: IconName; value: string; total?: string; label: string; lit?: boolean }) {
  return (
    <Surface tone="glass" style={styles.stat} accessible accessibilityLabel={`${label}: ${value}${total ?? ''}`}>
      <Icon name={icon} size={18} color={lit ? colors.gold : colors.mistFaint} strokeWidth={2} />
      <View style={styles.statValue}>
        <AppText variant="stat">{value}</AppText>
        {total ? (
          <AppText variant="caption" color={colors.mistFaint}>
            {total}
          </AppText>
        ) : null}
      </View>
      <AppText variant="caption" color={colors.mistDim}>
        {label}
      </AppText>
    </Surface>
  );
}

const CHAPTER_W = 156;

function ChapterTile({ id, name, theme, solvedSetIds, unlockAll, current }: { id: ChapterId; name: string; theme: string; solvedSetIds: Set<number>; unlockAll: boolean; current: boolean }) {
  const { t } = useT();
  const unlocked = isChapterUnlocked(id, solvedSetIds, unlockAll);
  const built = availableLevelIds.some((l) => chapterOf(l) === id);
  const count = solvedInChapter(id, solvedSetIds);
  const hue = chapterHues[id];
  const status = !built ? t('chapterSoon') : !unlocked ? t('chapterUnlockHint', { n: id - 1, k: UNLOCK_THRESHOLD }) : t('chapterProgress', { n: count });
  return (
    <PressableScale
      onPress={() => router.push('/map')}
      accessibilityRole="button"
      accessibilityLabel={`${t('chapter')} ${id}, ${name}. ${status}`}
      pressScale={0.96}
      style={[
        styles.tile,
        { backgroundImage: `linear-gradient(160deg, ${hexA(hue.glow, unlocked ? 0.32 : 0.1)} 0%, rgba(20,24,48,0.92) 70%)`, borderColor: current ? hexA(hue.glow, 0.6) : colors.stroke } as object,
        current && { boxShadow: shadows.glow(hue.glow, 0.28) },
      ]}
    >
      <View style={styles.tileHead}>
        <AppText variant="display" color={unlocked ? hue.glow : colors.mistFaint} style={styles.tileNum}>
          {String(id).padStart(2, '0')}
        </AppText>
        {!unlocked && <Icon name="lock" size={16} color={colors.mistFaint} strokeWidth={2} />}
      </View>
      <View style={styles.tileBody}>
        <AppText variant="title" color={unlocked ? colors.mist : colors.mistDim} numberOfLines={1}>
          {name}
        </AppText>
        <AppText variant="caption" color={colors.mistFaint} numberOfLines={1}>
          {theme}
        </AppText>
      </View>
      {unlocked && built ? (
        <View style={styles.tileFoot}>
          <ProgressBar value={count / 10} color={hue.glow} height={5} />
          <AppText variant="caption" color={colors.mistDim}>
            {status}
          </AppText>
        </View>
      ) : (
        <AppText variant="caption" color={colors.mistFaint} numberOfLines={2}>
          {status}
        </AppText>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  scroll: { flexGrow: 1, paddingHorizontal: 20 },
  column: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', gap: 16 },
  columnWide: { maxWidth: 1080 },
  stack: { gap: 16 },
  wideRow: { flexDirection: 'row', gap: 28, alignItems: 'flex-start' },
  wideCol: { flex: 1, gap: 16 },
  wideRight: { paddingTop: 24 },
  flex: { flex: 1 },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  threadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingLeft: 5,
    paddingRight: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.stroke,
  },
  spoolDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  pillNum: { fontVariant: ['tabular-nums'] },

  hero: { flexDirection: 'row', alignItems: 'stretch', minHeight: 196, marginTop: -4 },
  heroText: { flex: 1, justifyContent: 'center', gap: 16, paddingTop: 18, paddingRight: 4 },
  headline: { marginTop: 6, fontSize: 36, lineHeight: 41 },
  bubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceHi,
    borderWidth: 1,
    borderColor: colors.strokeHi,
    borderRadius: radius.md,
    borderTopRightRadius: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    maxWidth: 240,
  },
  bubbleTail: {
    position: 'absolute',
    right: -6,
    top: 10,
    width: 12,
    height: 12,
    backgroundColor: colors.surfaceHi,
    borderRightWidth: 1,
    borderTopWidth: 1,
    borderColor: colors.strokeHi,
    transform: [{ rotate: '45deg' }],
  },
  spindleWrap: { width: 120, alignItems: 'center', marginTop: -60 },

  continueCard: { gap: 18, padding: 20 },
  continueTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  continueTitle: { marginTop: 6, marginBottom: 2 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  doneBadge: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },

  dailyCard: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  flameBadge: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: colors.stroke },
  flameBadgeLit: { backgroundColor: colors.goldWash, borderColor: colors.goldSoft },
  flameNum: { fontSize: 14, lineHeight: 16, marginTop: 1, fontVariant: ['tabular-nums'] },
  dailyMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2, flexWrap: 'wrap' },

  statsRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, padding: 14, gap: 6, borderRadius: radius.md + 2 },
  statValue: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },

  section: { gap: 10, marginTop: 4 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  seeMap: { paddingHorizontal: 4, minHeight: 32 },
  strip: { gap: 12, paddingRight: 20 },
  tile: {
    width: CHAPTER_W,
    height: 168,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 14,
    justifyContent: 'space-between',
    backgroundColor: colors.indigo,
  },
  tileHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  tileNum: { fontSize: 28, lineHeight: 32 },
  tileBody: { gap: 1 },
  tileFoot: { gap: 6 },
});
