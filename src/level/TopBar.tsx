import React, { useRef } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { gameUiEvents, gameUiRects, type GameUiElement } from '../engine/events';
import { useT } from '../i18n';
import { useGame } from '../state/store';
import { colors, gradients, radius, shadows } from '../theme';
import { AppText } from '../ui/AppText';
import { Icon } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import { PressableScale } from '../ui/Pressable';

interface Props {
  levelId: number;
  chapter: number;
  onBack(): void;
  onHint(): void;
  onPause(): void;
  onToggleMute(): void;
  statusIcon?: 'plane' | 'battery';
}

/**
 * Slim level top bar. Every element is a real, addressable component: it
 * publishes its window rect and emits press/swipe events that a level can
 * listen to (and consume, to override the default action).
 */
export function TopBar({ levelId, chapter, statusIcon, onBack, onHint, onPause, onToggleMute }: Props) {
  const { t } = useT();
  const threads = useGame((s) => s.threads);
  const muted = useGame((s) => s.settings.muted);

  const dotRef = useRef<React.ComponentRef<typeof View>>(null);
  const measureDot = () =>
    dotRef.current?.measureInWindow((x, y, w, h) => {
      gameUiRects.logoDot = { x, y, w, h };
    });

  // a level's status icon needs room: tighten the bar so nothing overlaps on narrow phones
  const icon = statusIcon ? [styles.icon, styles.iconTight] : styles.icon;

  const press = (element: GameUiElement, fallback?: () => void) => {
    const consumed = gameUiEvents.emit('press', { element });
    if (!consumed) fallback?.();
  };

  return (
    <View style={styles.bar}>
      <Measured element="back">
        <PressableScale style={icon} onPress={() => press('back', onBack)} accessibilityRole="button" accessibilityLabel={t('back')}>
          <Icon name="back" size={22} />
        </PressableScale>
      </Measured>

      <Measured element="badge" swipeable>
        <PressableScale style={styles.badge} onPress={() => press('badge')} accessibilityLabel={`${t('level')} ${levelId}${chapter === 2 ? `, ${t('star')}` : ''}`}>
          <AppText variant="bodyStrong" color={colors.gold}>
            {levelId}
          </AppText>
          {/* Chapter mark: Knot-chapter levels carry a small star (Level 12 counts it). */}
          {chapter === 2 && <Icon name="star" size={11} color={colors.gold} strokeWidth={2} />}
        </PressableScale>
      </Measured>

      <View style={styles.logoWrap}>
        <Measured element="logo">
          <Logo size={statusIcon ? 14 : undefined} onPress={() => press('logo')} onDotPress={() => press('logoDot')} dotRef={dotRef} onDotLayout={measureDot} />
        </Measured>
      </View>

      {statusIcon && (
        <Measured element="status" draggable>
          <View style={styles.status} accessible accessibilityRole="button" accessibilityLabel={t(statusIcon === 'plane' ? 'statusPlane' : 'statusBattery')} accessibilityHint={t('statusDragHint')}>
            <Icon name={statusIcon} size={18} color={colors.mistDim} strokeWidth={1.5} />
          </View>
        </Measured>
      )}

      <Measured element="threads">
        <PressableScale style={[styles.threads, statusIcon && styles.threadsTight]} onPress={() => press('threads')} accessibilityLabel={`${threads} ${t('threads')}`}>
          <View style={styles.spoolDot}>
            <Icon name="spool" size={11} color={colors.onGold} strokeWidth={2.2} />
          </View>
          <AppText variant="bodyStrong" style={styles.num}>
            {threads}
          </AppText>
        </PressableScale>
      </Measured>

      <Measured element="mute">
        <PressableScale style={icon} onPress={() => press('mute', onToggleMute)} accessibilityRole="button" accessibilityLabel={muted ? t('unmute') : t('mute')}>
          <Icon name={muted ? 'muted' : 'sound'} size={21} color={muted ? colors.rose : colors.mist} />
        </PressableScale>
      </Measured>
      <Measured element="pause">
        <PressableScale style={icon} onPress={() => press('pause', onPause)} accessibilityRole="button" accessibilityLabel={t('pause')}>
          <Icon name="pause" size={20} />
        </PressableScale>
      </Measured>
      <Measured element="hint">
        <PressableScale style={icon} onPress={() => press('hint', onHint)} accessibilityRole="button" accessibilityLabel={t('hint')}>
          <View style={styles.hintDisc}>
            <Icon name="hint" size={19} color={colors.onGold} strokeWidth={2.1} />
          </View>
        </PressableScale>
      </Measured>
    </View>
  );
}

/** Wraps an element, records its window rect and (optionally) reports swipes. */
export function Measured({
  element,
  children,
  swipeable,
  draggable,
  style,
}: {
  element: GameUiElement;
  children: React.ReactNode;
  swipeable?: boolean;
  /** Reports drags in window coordinates so a level can pull the element into its scene. */
  draggable?: boolean;
  style?: object;
}) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const onLayout = (_e: LayoutChangeEvent) => {
    ref.current?.measureInWindow((x, y, w, h) => {
      gameUiRects[element] = { x, y, w, h };
    });
  };
  const emitSwipe = (dx: number, dy: number) => gameUiEvents.emit('swipe', { element, dx, dy });
  const view = (
    <View ref={ref} onLayout={onLayout} collapsable={false} style={style}>
      {children}
    </View>
  );
  if (draggable) {
    const emitDrag = (phase: 'start' | 'move' | 'end', x: number, y: number) => gameUiEvents.emit('drag', { element, phase, x, y });
    const press = () => gameUiEvents.emit('press', { element });
    const drag = Gesture.Pan()
      .minDistance(4)
      .onStart((e) => scheduleOnRN(emitDrag, 'start', e.absoluteX, e.absoluteY))
      .onUpdate((e) => scheduleOnRN(emitDrag, 'move', e.absoluteX, e.absoluteY))
      .onEnd((e) => scheduleOnRN(emitDrag, 'end', e.absoluteX, e.absoluteY));
    const tap = Gesture.Tap().onEnd(() => scheduleOnRN(press));
    return <GestureDetector gesture={Gesture.Exclusive(drag, tap)}>{view}</GestureDetector>;
  }
  if (!swipeable) return view;
  const pan = Gesture.Pan()
    .minDistance(14)
    .onEnd((e) => {
      scheduleOnRN(emitSwipe, e.translationX, e.translationY);
    });
  return <GestureDetector gesture={pan}>{view}</GestureDetector>;
}

const styles = StyleSheet.create({
  bar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 2,
  },
  icon: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  hintDisc: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gold,
    backgroundImage: gradients.gold,
    boxShadow: shadows.goldSoft,
  } as object,
  badge: {
    minWidth: 38,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 3,
    marginLeft: 2,
  },
  iconTight: { width: 34 },
  threadsTight: { paddingHorizontal: 3, gap: 3 },
  status: { width: 26, height: 44, alignItems: 'center', justifyContent: 'center' },
  logoWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  threads: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    height: 44,
  },
  spoolDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  num: { fontVariant: ['tabular-nums'] },
});
