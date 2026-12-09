import { Redirect, router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deviceEventLog, deviceEvents, type DeviceEventName } from '../engine/events';
import { levels } from '../levels';
import { useGame } from '../state/store';
import { colors, radius } from '../theme';
import { AmbientNet } from '../ui/AmbientNet';
import { AppText } from '../ui/AppText';
import { Icon } from '../ui/Icon';
import { PressableScale } from '../ui/Pressable';
import { Spindle, type SpindleMood } from '../ui/Spindle';

const MOODS: SpindleMood[] = ['calm', 'giggle', 'point', 'sleep', 'cheer'];

/** Every simulated device event, so device-trick levels are testable on an emulator. */
const SIMULATIONS: { label: string; fire: () => void }[] = [
  { label: 'Tilt left', fire: () => deviceEvents.emit('tilt', { x: -0.7, y: 0 }) },
  { label: 'Tilt right', fire: () => deviceEvents.emit('tilt', { x: 0.7, y: 0 }) },
  { label: 'Tilt level', fire: () => deviceEvents.emit('tilt', { x: 0, y: 0 }) },
  { label: 'Shake', fire: () => deviceEvents.emit('shake', undefined) },
  { label: 'Upside down', fire: () => deviceEvents.emit('upsideDown', undefined) },
  { label: 'Dark mode on', fire: () => deviceEvents.emit('darkMode', { dark: true }) },
  { label: 'Dark mode off', fire: () => deviceEvents.emit('darkMode', { dark: false }) },
  { label: 'Power connected', fire: () => deviceEvents.emit('powerConnected', { connected: true }) },
  { label: 'Power disconnected', fire: () => deviceEvents.emit('powerConnected', { connected: false }) },
  { label: 'Airplane mode on', fire: () => deviceEvents.emit('airplaneMode', { on: true }) },
  { label: 'Airplane mode off', fire: () => deviceEvents.emit('airplaneMode', { on: false }) },
  { label: 'Cover light sensor', fire: () => deviceEvents.emit('light', { lux: 0 }) },
  { label: 'Uncover light sensor', fire: () => deviceEvents.emit('light', { lux: 300 }) },
  { label: 'Rotate → landscape', fire: () => deviceEvents.emit('orientation', { landscape: true }) },
  { label: 'Rotate → portrait', fire: () => deviceEvents.emit('orientation', { landscape: false }) },
  { label: 'Volume up', fire: () => deviceEvents.emit('volumeUp', undefined) },
  { label: 'Mic blow', fire: () => deviceEvents.emit('micBlow', { amplitude: 0.9 }) },
  { label: 'Screenshot', fire: () => deviceEvents.emit('screenshot', undefined) },
  { label: 'App → background', fire: () => deviceEvents.emit('background', undefined) },
  { label: 'App → foreground', fire: () => deviceEvents.emit('foreground', undefined) },
];

export default function DebugMenu() {
  const insets = useSafeAreaInsets();
  const debug = useGame((s) => s.debug);
  const setDebug = useGame((s) => s.setDebug);
  const addThreads = useGame((s) => s.addThreads);
  const [, force] = useState(0);
  if (!__DEV__) return <Redirect href="/home" />;

  return (
    <View style={styles.root}>
      <AmbientNet intensity={0.2} />
      <View style={[styles.header, { paddingTop: insets.top + 4 }]}>
        <PressableScale style={styles.iconBtn} onPress={() => router.back()} accessibilityLabel="Back">
          <Icon name="back" size={22} />
        </PressableScale>
        <AppText variant="title">Debug</AppText>
        <View style={styles.iconBtn} />
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 40 }]}>
        <Section title="Flags">
          <Row label="Unlock all chapters">
            <Switch value={debug.unlockAll} onValueChange={(v) => setDebug({ unlockAll: v })} />
          </Row>
          <Row label="FPS overlay">
            <Switch value={debug.fps} onValueChange={(v) => setDebug({ fps: v })} />
          </Row>
          <View style={styles.wrap}>
            <Chip label="+10 Threads" onPress={() => addThreads(10)} />
            <Chip label="Threads → 0" onPress={() => addThreads(-9999)} />
            <Chip label="Clear session" onPress={() => useGame.getState().clearSession()} />
          </View>
        </Section>

        <Section title="Spindle moods">
          <View style={styles.moods}>
            {MOODS.map((m) => (
              <View key={m} style={styles.mood}>
                <Spindle size={100} mood={m} wave={m === 'calm'} />
                <AppText variant="caption" color={colors.mistDim}>
                  {m}
                </AppText>
              </View>
            ))}
          </View>
        </Section>

        <Section title="Jump to level">
          <View style={styles.wrap}>
            {levels.map((l) => (
              <Chip key={l.id} label={`${l.id} · ${l.title}`} onPress={() => router.push(`/level/${l.id}`)} />
            ))}
          </View>
        </Section>

        <Section title="Simulate device events">
          <View style={styles.wrap}>
            {SIMULATIONS.map((s) => (
              <Chip
                key={s.label}
                label={s.label}
                onPress={() => {
                  s.fire();
                  force((n) => n + 1);
                }}
              />
            ))}
          </View>
          <AppText variant="caption" color={colors.mistDim}>
            Recent: {deviceEventLog.map((e: { name: DeviceEventName }) => e.name).join(', ') || '—'}
          </AppText>
          <AppText variant="caption" color={colors.mistFaint}>
            Events fire on a shared bus. Open a level, come here (it stays mounted underneath), fire an event, then go
            back to see the level react.
          </AppText>
        </Section>
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <AppText variant="label" color={colors.gold}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <AppText variant="body">
        {label}
      </AppText>
      {children}
    </View>
  );
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale style={styles.chip} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <AppText variant="caption">
        {label}
      </AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  moods: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-around", rowGap: 4 },
  mood: { alignItems: 'center' },
  root: { flex: 1, backgroundColor: colors.ink },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 14 },
  card: { backgroundColor: 'rgba(22,27,51,0.9)', borderRadius: radius.md, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line },
});
