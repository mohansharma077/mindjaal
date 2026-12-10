import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deviceEvents, gameUiEvents, gameUiRects } from '../engine/events';
import type { GameUiApi, LevelDef, LevelHost } from '../engine/types';
import { levelAfter } from '../game/progression';
import { DOZE_AFTER_MS, moodAfterWrong, moodDuration, type SpindleMood } from '../game/spindleMood';
import { translate, useT } from '../i18n';
import { availableLevelIds } from '../levels';
import { playSfx } from '../services/audio';
import { haptics } from '../services/haptics';
import { useGame, type SolveOutcome } from '../state/store';
import { colors } from '../theme';
import { AmbientNet } from '../ui/AmbientNet';
import { AppText } from '../ui/AppText';
import { Spindle } from '../ui/Spindle';
import { HintSheet } from './HintSheet';
import { PauseMenu } from './PauseMenu';
import { SolveOverlay } from './SolveOverlay';
import { useDeviceFeeds } from '../services/device';
import { Measured, TopBar } from './TopBar';
import { WrongFeedback, type WrongFeedbackHandle } from './WrongFeedback';

type Overlay = 'none' | 'hint' | 'pause';

export function LevelScreen({ level, daily }: { level: LevelDef; daily: boolean }) {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const startSession = useGame((s) => s.startSession);
  const reducedMotionSetting = useGame((s) => s.settings.reducedMotion);
  const initialWrong = useGame.getState().session?.levelId === level.id ? useGame.getState().session!.wrong : 0;

  const [wrong, setWrong] = useState(initialWrong);
  const [overlay, setOverlay] = useState<Overlay>('none');
  const [outcome, setOutcome] = useState<SolveOutcome | null>(null);
  const [restartKey, setRestartKey] = useState(0);
  const [hintFree, setHintFree] = useState(false);
  const [hintExtra, setHintExtra] = useState<React.ReactNode | null>(null);
  const [headerH, setHeaderH] = useState(0);

  const feedback = useRef<WrongFeedbackHandle>(null);
  const wrongRef = useRef(initialWrong);
  const lineIdx = useRef(0);
  const solvedRef = useRef(false);
  const frozen = useSharedValue(false);

  useEffect(() => {
    startSession(level.id, daily);
  }, [level.id, daily, startSession]);

  const spindle = useSpindleMood();

  useEffect(() => {
    frozen.value = overlay !== 'none' || outcome !== null;
  }, [overlay, outcome, frozen]);

  const onWrong = useCallback<LevelHost['onWrong']>(
    (at, message) => {
      if (solvedRef.current) return;
      wrongRef.current += 1;
      setWrong(wrongRef.current);
      useGame.getState().setSessionWrong(wrongRef.current);
      haptics.thud();
      playSfx('wrong', { volume: 0.8 });
      if (at) feedback.current?.ripple(at.x, at.y);
      spindle.react(moodAfterWrong(wrongRef.current));
      const lines = level.wrongLines;
      const text = message ?? lines[lineIdx.current++ % lines.length];
      feedback.current?.say(text, 'wrong');
    },
    [level.wrongLines, spindle],
  );

  const onSolved = useCallback(() => {
    if (solvedRef.current) return;
    solvedRef.current = true;
    spindle.stop();
    const result = useGame.getState().recordSolve(level.id, wrongRef.current, daily);
    useGame.getState().clearSession();
    setOverlay('none');
    setOutcome(result);
  }, [level.id, daily, spindle]);

  // real sensors and broadcasts for this level's tricks, released when it closes
  useDeviceFeeds(level.capabilities);

  const host = useMemo<LevelHost>(() => {
    const gameUi: GameUiApi = {
      on: (type, fn) => gameUiEvents.on(type, fn),
      rect: (el) => gameUiRects[el],
      setHintFree,
      setHintExtra,
    };
    return {
      levelId: level.id,
      onSolved,
      onWrong,
      whisper: (m) => {
        spindle.wake();
        feedback.current?.say(m, 'whisper');
      },
      isSolved: () => solvedRef.current,
      frozen,
      reducedMotion: reducedMotionSetting,
      haptics,
      audio: { play: playSfx },
      sensors: deviceEvents as unknown as LevelHost['sensors'],
      mic: deviceEvents as unknown as LevelHost['mic'],
      lifecycle: deviceEvents as unknown as LevelHost['lifecycle'],
      systemEvents: deviceEvents,
      gameUi,
    };
  }, [level.id, onSolved, onWrong, frozen, reducedMotionSetting, spindle]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.dismissTo('/map');
  };
  const toMap = () => router.dismissTo('/map'); // pop back to an existing map instead of stacking another
  const next = levelAfter(level.id, availableLevelIds);

  const restart = () => {
    wrongRef.current = 0;
    setWrong(0);
    useGame.getState().setSessionWrong(0);
    setHintExtra(null);
    setHintFree(false);
    setOverlay('none');
    setRestartKey((k) => k + 1);
  };

  const openHint = () => {
    gameUiEvents.emit('hintOpened', undefined);
    setOverlay('hint');
  };
  const closeHint = () => {
    gameUiEvents.emit('hintClosed', undefined);
    setOverlay('none');
  };
  const openPause = () => {
    gameUiEvents.emit('pauseOpened', undefined);
    playSfx('whoosh', { volume: 0.4 });
    setOverlay('pause');
  };
  const closePause = () => {
    gameUiEvents.emit('pauseClosed', undefined);
    setOverlay('none');
  };
  const toggleMute = () => {
    const muted = !useGame.getState().settings.muted;
    useGame.getState().setSetting('muted', muted);
    gameUiEvents.emit('muteChanged', { muted });
  };

  const share = async () => {
    const title = level.title;
    const tries = wrongRef.current + 1;
    try {
      await Share.share({
        message: translate('shareText', {
          title,
          n: tries,
          tries: translate(tries === 1 ? 'tryWord' : 'triesWord'),
        }),
      });
    } catch {
      // user dismissed
    }
  };

  const Content = level.Content;

  return (
    <View style={styles.root}>
      <AmbientNet chapter={level.chapter} intensity={0.55} />
      <View style={{ paddingTop: insets.top }} onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
        <TopBar levelId={level.id} chapter={level.chapter} statusIcon={level.statusIcon} onBack={goBack} onHint={openHint} onPause={openPause} onToggleMute={toggleMute} />
        <Animated.View entering={FadeIn.duration(400)} style={styles.promptWrap}>
          <Measured element="prompt">
            <Prompt text={level.prompt} tint={level.promptTint ? { word: level.promptTint.word, color: level.promptTint.color } : undefined} />
          </Measured>
          <Measured element="counter" style={styles.counterWrap}>
            <View style={styles.counter} accessible accessibilityLabel={`${t('wrongCounter')}: ${wrong}`}>
              {Array.from({ length: Math.min(wrong, 8) }).map((_, i) => (
                <View key={i} style={styles.counterDot} />
              ))}
              {wrong === 0 && <View style={[styles.counterDot, styles.counterDotEmpty]} />}
              {wrong > 8 && (
                <AppText variant="caption" color={colors.rose}>
                  +{wrong - 8}
                </AppText>
              )}
            </View>
          </Measured>
        </Animated.View>
      </View>

      <View style={styles.scene} key={restartKey} onTouchStart={spindle.wake} onPointerDown={spindle.wake}>
        <Content host={host} />
        <WrongFeedback ref={feedback} reducedMotion={reducedMotionSetting} />
      </View>

      {/* Spindle dangles beside the counter, over the scene but under every overlay; touches pass through her */}
      {headerH > 0 && !outcome && (
        <View style={[styles.spindle, { top: headerH - 46 }]} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
          <Spindle size={52} wave={false} mood={spindle.mood} />
        </View>
      )}

      {overlay === 'hint' && (
        <HintSheet levelId={level.id} hints={level.hints} free={hintFree} extra={hintExtra} onClose={closeHint} />
      )}
      {overlay === 'pause' && (
        <PauseMenu
          onResume={closePause}
          onRestart={restart}
          onMap={toMap}
          onSettings={() => {
            closePause();
            router.push('/settings');
          }}
        />
      )}
      {outcome && (
        <SolveOverlay
          title={level.title}
          tries={wrong + 1}
          outcome={outcome}
          reducedMotion={reducedMotionSetting}
          hasNext={next !== null}
          onShare={share}
          onMap={toMap}
          onNext={() => next !== null && router.replace(`/level/${next}`)}
        />
      )}
    </View>
  );
}

/**
 * Spindle's mood during a level: a reaction (giggle, point) that fades back to
 * calm, and a doze after a long spell without touches. Any touch wakes her.
 */
function useSpindleMood() {
  const [mood, setMood] = useState<SpindleMood>('calm');
  const back = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doze = useRef<ReturnType<typeof setTimeout> | null>(null);
  const api = useMemo(() => {
    const clear = () => {
      if (back.current) clearTimeout(back.current);
      if (doze.current) clearTimeout(doze.current);
      back.current = doze.current = null;
    };
    const react = (m: SpindleMood) => {
      if (back.current) clearTimeout(back.current);
      setMood(m);
      const d = moodDuration(m);
      if (d) back.current = setTimeout(() => setMood('calm'), d);
    };
    const wake = () => {
      if (doze.current) clearTimeout(doze.current);
      setMood((m) => (m === 'sleep' ? 'calm' : m));
      doze.current = setTimeout(() => react('sleep'), DOZE_AFTER_MS);
    };
    return { react, wake, clear };
  }, []);
  useEffect(() => {
    api.wake();
    return api.clear;
  }, [api]);
  return useMemo(() => ({ mood, react: api.react, wake: api.wake, stop: api.clear }), [mood, api]);
}

const bare = (w: string) => w.replace(/[.,!?:;“”"']/g, '').toLowerCase();

/** The level prompt. Every word is a real, tappable element (some levels hide answers here). */
function Prompt({ text, tint }: { text: string; tint?: { word: string; color: string } }) {
  const words = text.split(' ');
  return (
    <AppText variant="display" center accessibilityRole="header">
      {words.map((w, i) => {
        const tinted = !!tint && bare(w) === bare(tint.word);
        return (
          <React.Fragment key={i}>
            <AppText
              variant="display"
              color={tinted ? tint!.color : undefined}
              onPress={() => gameUiEvents.emit('promptWord', { index: i, word: bare(w), tinted })}
              suppressHighlighting
            >
              {w}
            </AppText>
            {i < words.length - 1 ? ' ' : ''}
          </React.Fragment>
        );
      })}
    </AppText>
  );
}

/** Shown for level ids that exist in the design but are not woven yet. */
export function MissingLevel() {
  const { t } = useT();
  return (
    <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}>
      <AmbientNet />
      <AppText variant="title">{t('comingSoon')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  promptWrap: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 4, alignItems: 'center', gap: 8 },
  spindle: { position: 'absolute', right: 6 },
  counterWrap: { alignSelf: 'center' },
  counter: { flexDirection: 'row', gap: 5, alignItems: 'center', height: 14, paddingHorizontal: 8 },
  counterDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.rose },
  counterDotEmpty: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.mistFaint },
  scene: { flex: 1, overflow: 'hidden' },
});
