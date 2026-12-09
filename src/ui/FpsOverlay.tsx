import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors } from '../theme';
import { AppText } from './AppText';

/** Debug-only overlay: UI-thread fps (Reanimated frames) and JS-thread fps. */
export function FpsOverlay() {
  const [ui, setUi] = useState(0);
  const [js, setJs] = useState(0);
  const frames = useSharedValue(0);
  const last = useSharedValue(0);

  useFrameCallback((f) => {
    frames.value += 1;
    if (last.value === 0) last.value = f.timestamp;
    const dt = f.timestamp - last.value;
    if (dt >= 1000) {
      scheduleOnRN(setUi, Math.round((frames.value * 1000) / dt));
      frames.value = 0;
      last.value = f.timestamp;
    }
  });

  useEffect(() => {
    let count = 0;
    let start = performance.now();
    let raf = 0;
    const loop = () => {
      count++;
      const now = performance.now();
      if (now - start >= 1000) {
        setJs(Math.round((count * 1000) / (now - start)));
        count = 0;
        start = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <View style={styles.box} pointerEvents="none">
      <AppText variant="caption" latin color={ui >= 55 ? colors.mint : colors.rose}>
        UI {ui}
      </AppText>
      <AppText variant="caption" latin color={js >= 55 ? colors.mint : colors.rose}>
        JS {js}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    right: 8,
    bottom: 40,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
});
