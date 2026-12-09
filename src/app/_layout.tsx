import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { NotoSansDevanagari_400Regular, NotoSansDevanagari_600SemiBold } from '@expo-google-fonts/noto-sans-devanagari';
import { Sora_600SemiBold, Sora_700Bold } from '@expo-google-fonts/sora';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { deviceEvents } from '../engine/events';
import { lockPortrait } from '../services/device';
import { initAudio, preloadSfx } from '../services/audio';
import { useGame } from '../state/store';
import { colors } from '../theme';
import { FpsOverlay } from '../ui/FpsOverlay';

SystemUI.setBackgroundColorAsync(colors.ink).catch(() => {});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Sora_600SemiBold,
    Sora_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    NotoSansDevanagari_400Regular,
    NotoSansDevanagari_600SemiBold,
  });
  const hydrated = useGame((s) => s.hydrated);
  const showFps = useGame((s) => s.debug.fps);

  useEffect(() => {
    initAudio().then(preloadSfx);
    lockPortrait(); // only Level 30 unlocks rotation
    // App lifecycle feeds the device-event bus (levels like "The Shy Ghost" listen).
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') deviceEvents.emit('background', undefined);
      if (state === 'active') deviceEvents.emit('foreground', undefined);
    });
    return () => sub.remove();
  }, []);

  if (!fontsLoaded || !hydrated) {
    return <View style={styles.root} />;
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.ink },
            animation: 'fade',
          }}
        />
        {__DEV__ && showFps && <FpsOverlay />}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.ink, userSelect: 'none' } });
