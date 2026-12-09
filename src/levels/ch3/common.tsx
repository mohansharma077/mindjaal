import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import type { Emitter } from '../../engine/emitter';
import type { DeviceEvents } from '../../engine/events';
import type { LevelHost } from '../../engine/types';
import { useT } from '../../i18n';
import { colors, radius } from '../../theme';
import { AppText } from '../../ui/AppText';
import { Spindle } from '../../ui/Spindle';
import { Button } from '../../ui/Pressable';
import { Sky } from '../art';

export { inRect, SceneText } from '../ch2/common';

/** The Machine chapter's teal night: every Chapter 3 scene sits on this. */
export function TealSky({ opacity }: { opacity?: number }) {
  return <Sky top="#0B2530" bottom="#134049" opacity={opacity} />;
}

export const teal = {
  glow: '#4ED8E0',
  soft: '#2C8C94',
  deep: '#0B2530',
  metal: '#5F7F89',
  metalHi: '#8FB3BC',
  panel: '#173640',
  paper: '#E3F7F8',
  warm: '#FFD27A',
} as const;

/**
 * Subscribes a level to one device event for its lifetime. Events are
 * ignored while the scene is frozen (paused, hint open, solved).
 */
export function useDeviceEvent<K extends keyof DeviceEvents>(host: LevelHost, type: K, fn: (p: DeviceEvents[K]) => void) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    const bus = host.systemEvents as Emitter<DeviceEvents>;
    return bus.on(type, (p) => {
      if (host.frozen.get() || host.isSolved()) return;
      ref.current(p);
    });
  }, [host, type]);
}

/**
 * The in-context permission ask: Spindle explains first, the system dialog
 * comes only after "Allow". "Not now" points to the touch-only way.
 */
export function PermissionAsk({ title, body, allow, notNow, onAllow, onNotNow }: {
  title: string;
  body: string;
  allow: string;
  notNow: string;
  onAllow(): void;
  onNotNow(): void;
}) {
  return (
    <Animated.View entering={FadeIn.duration(350)} exiting={FadeOut.duration(200)} style={styles.scrim}>
      <View style={styles.card} accessibilityViewIsModal>
        <View style={styles.spindle}>
          <Spindle size={70} wave={false} />
        </View>
        <AppText variant="title" center accessibilityRole="header">
          {title}
        </AppText>
        <AppText variant="body" center color={colors.mistDim}>
          {body}
        </AppText>
        <Button label={allow} onPress={onAllow} />
        <Button label={notNow} kind="ghost" onPress={onNotNow} />
      </View>
    </Animated.View>
  );
}

export function useMicStrings() {
  const { t } = useT();
  return { title: t('micAskTitle'), body: t('micAskBody'), allow: t('micAllow'), notNow: t('micNotNow'), denied: t('micDenied') };
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(5,12,18,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    alignSelf: 'stretch',
    backgroundColor: 'rgba(16,40,48,0.97)',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(78,216,224,0.35)',
    padding: 20,
    paddingTop: 8,
    gap: 10,
  },
  spindle: { alignItems: 'center', height: 76, overflow: 'hidden' },
});
