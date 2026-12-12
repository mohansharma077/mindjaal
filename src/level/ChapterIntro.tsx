import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../i18n';
import { chapters } from '../levels';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import { chapterHues, colors, gradients, radius, shadows, type ChapterId } from '../theme';
import { AmbientNet } from '../ui/AmbientNet';
import { AppText } from '../ui/AppText';
import { Spindle } from '../ui/Spindle';
import { Button, PressableScale } from '../ui/Pressable';

/**
 * Spindle's chapter intro: she drops down her thread and says 2–3 short lines.
 * Tap to advance; Skip at any time. Shown once per chapter.
 */
export function ChapterIntro({ chapter, onDone }: { chapter: ChapterId; onDone(): void }) {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const meta = chapters[chapter - 1];
  const lines = meta.intro;
  const [i, setI] = useState(0);
  const drop = useSharedValue(0);
  const hue = chapterHues[chapter].glow;
  const last = i >= lines.length - 1;

  useEffect(() => {
    drop.set(withDelay(250, withSpring(1, { stiffness: 90, damping: 9 })));
    playSfx('whoosh', { volume: 0.35, rate: 0.8 });
  }, [drop]);

  const advance = () => {
    if (last) return;
    playSfx('pluck', { volume: 0.45, rate: 1 + i * 0.12 });
    haptics.tick();
    setI(i + 1);
  };

  return (
    <View style={styles.root}>
      <AmbientNet chapter={chapter} intensity={0.8} />
      <Pressable style={StyleSheet.absoluteFill} onPress={advance} accessibilityRole="button" accessibilityLabel={lines[i]} accessibilityHint={last ? undefined : t('tapToContinue')} />
      <View style={[styles.content, { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 32 }]} pointerEvents="box-none">
          <Animated.View entering={FadeInDown.duration(600).delay(150)} style={styles.head} pointerEvents="none">
            <AppText variant="label" color={hue} center>
              {t('chapter')} {chapter}
            </AppText>
            <AppText variant="hero" center>
              {meta.name}
            </AppText>
          </Animated.View>

          <View style={styles.spindle} pointerEvents="none">
            <Spindle size={150} drop={drop} />
          </View>

          <View style={styles.bubbleWrap} pointerEvents="none">
            <Animated.View key={i} entering={FadeIn.duration(450)} exiting={FadeOut.duration(150)} style={[styles.bubble, { borderColor: hue + '55' }]}>
              <AppText variant="body" center style={styles.line}>
                {lines[i]}
              </AppText>
            </Animated.View>
            <View style={styles.dots}>
              {lines.map((_, k) => (
                <View key={k} style={[styles.dot, k === i && { backgroundColor: hue, width: 16 }]} />
              ))}
            </View>
          </View>

          <View style={styles.footer} pointerEvents="box-none">
            {last ? (
              <Animated.View entering={FadeIn.duration(400)}>
                <Button label={t('chapterIntroCta')} iconName="play" onPress={onDone} />
              </Animated.View>
            ) : (
              <AppText variant="caption" color={colors.mistFaint} center>
                {t('tapToContinue')}
              </AppText>
            )}
          </View>
        </View>
      <PressableScale style={[styles.skip, { top: insets.top + 8 }]} onPress={onDone} accessibilityRole="button" accessibilityLabel={t('skip')}>
        <AppText variant="bodyStrong" color={colors.mistDim}>
          {t('skip')}
        </AppText>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  content: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 28 },
  head: { gap: 4, alignItems: 'center' },
  spindle: { alignItems: 'center', marginTop: -10 },
  bubbleWrap: { alignItems: 'center', gap: 14, minHeight: 130, justifyContent: 'flex-start', alignSelf: 'stretch' },
  bubble: {
    alignSelf: 'stretch',
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: radius.xl,
    borderWidth: 1,
    backgroundColor: 'rgba(22,27,51,0.86)',
    backgroundImage: gradients.surface,
    boxShadow: shadows.card,
  } as object,
  line: { fontSize: 18, lineHeight: 26 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.mistFaint },
  footer: { minHeight: 56, justifyContent: 'center', alignSelf: 'stretch' },
  skip: { position: 'absolute', right: 16, paddingHorizontal: 16, height: 38, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.stroke },
});
