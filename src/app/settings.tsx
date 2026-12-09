import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT, type UiKey } from '../i18n';
import { useGame, type Settings } from '../state/store';
import { colors, fonts, radius, fill } from '../theme';
import { AmbientNet } from '../ui/AmbientNet';
import { AppText } from '../ui/AppText';
import { Icon } from '../ui/Icon';
import { Button, PressableScale } from '../ui/Pressable';

const toggles: { key: keyof Settings; label: UiKey }[] = [
  { key: 'sound', label: 'sound' },
  { key: 'music', label: 'music' },
  { key: 'haptics', label: 'hapticsLabel' },
  { key: 'reducedMotion', label: 'reducedMotion' },
];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const settings = useGame((s) => s.settings);
  const setSetting = useGame((s) => s.setSetting);
  const playerName = useGame((s) => s.playerName);
  const setPlayerName = useGame((s) => s.setPlayerName);
  const resetProgress = useGame((s) => s.resetProgress);
  const [confirming, setConfirming] = useState(false);

  return (
    <View style={styles.root}>
      <AmbientNet intensity={0.35} />
      <View style={[styles.header, { paddingTop: insets.top + 4 }]}>
        <PressableScale style={styles.iconBtn} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} accessibilityRole="button" accessibilityLabel={t('back')}>
          <Icon name="back" size={22} />
        </PressableScale>
        <AppText variant="title" accessibilityRole="header">
          {t('settings')}
        </AppText>
        <View style={styles.iconBtn} />
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.card}>
          {toggles.map(({ key, label }, i) => (
            <View key={key} style={[styles.row, i > 0 && styles.divider]}>
              <AppText variant="body">{t(label)}</AppText>
              <Switch
                value={settings[key] as boolean}
                onValueChange={(v) => setSetting(key, v as never)}
                trackColor={{ false: colors.indigoHi, true: colors.goldSoft }}
                thumbColor={settings[key] ? colors.gold : colors.mistDim}
                accessibilityLabel={t(label)}
              />
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <AppText variant="label" color={colors.mistDim}>
            {t('language')}
          </AppText>
          <View style={styles.segment}>
            {(['en', 'hi'] as const).map((lang) => {
              const active = settings.language === lang;
              return (
                <PressableScale
                  key={lang}
                  onPress={() => setSetting('language', lang)}
                  style={[styles.segBtn, active && styles.segActive]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={lang === 'en' ? 'English' : 'हिन्दी'}
                >
                  <AppText variant="bodyStrong" latin={lang === 'en'} color={active ? colors.ink : colors.mist} style={lang === 'hi' ? { fontFamily: fonts.devaSemi } : undefined}>
                    {lang === 'en' ? 'English' : 'हिन्दी'}
                  </AppText>
                </PressableScale>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <AppText variant="label" color={colors.mistDim}>
            {t('playerName')}
          </AppText>
          <TextInput
            value={playerName}
            onChangeText={setPlayerName}
            placeholder={t('playerNamePlaceholder')}
            placeholderTextColor={colors.mistFaint}
            style={styles.input}
            maxLength={24}
            autoCorrect={false}
            accessibilityLabel={t('playerName')}
          />
        </View>

        <Button label={t('resetProgress')} kind="ghost" onPress={() => setConfirming(true)} />
      </ScrollView>

      {confirming && (
        <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.modal} accessibilityViewIsModal>
          <View style={styles.dialog}>
            <AppText variant="title" accessibilityRole="header">
              {t('resetConfirmTitle')}
            </AppText>
            <AppText variant="body" color={colors.mistDim}>
              {t('resetConfirmBody')}
            </AppText>
            <View style={styles.dialogActions}>
              <Button label={t('cancel')} kind="ghost" onPress={() => setConfirming(false)} style={{ flex: 1 }} />
              <Button
                label={t('reset')}
                kind="danger"
                onPress={() => {
                  resetProgress();
                  setConfirming(false);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 20, gap: 16 },
  card: {
    backgroundColor: 'rgba(22,27,51,0.85)',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 12,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 },
  segment: { flexDirection: 'row', gap: 8 },
  segBtn: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  segActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  input: {
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    color: colors.mist,
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
  },
  modal: { ...fill, backgroundColor: 'rgba(5,7,15,0.8)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 380, backgroundColor: colors.indigo, borderRadius: radius.lg, padding: 22, gap: 12, borderWidth: 1, borderColor: colors.line },
  dialogActions: { flexDirection: 'row', gap: 12, marginTop: 8 },
});
