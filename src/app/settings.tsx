import React, { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT, type UiKey } from '../i18n';
import { availableLevelIds } from '../levels';
import { useGame, type Settings } from '../state/store';
import { colors, fonts, maxContentWidth, radius, springSoft, stagger } from '../theme';
import { AmbientNet } from '../ui/AmbientNet';
import { AppText } from '../ui/AppText';
import { Dialog } from '../ui/Dialog';
import { Icon, type IconName } from '../ui/Icon';
import { ProgressBar } from '../ui/Progress';
import { Button } from '../ui/Pressable';
import { ScreenHeader } from '../ui/ScreenHeader';
import { Surface } from '../ui/Surface';
import { ToggleRow } from '../ui/Toggle';

type ToggleDef = { key: keyof Settings; label: UiKey; desc: UiKey; icon: IconName };

const soundFeel: ToggleDef[] = [
  { key: 'sound', label: 'sound', desc: 'soundDesc', icon: 'sound' },
  { key: 'music', label: 'music', desc: 'musicDesc', icon: 'sparkle' },
  { key: 'haptics', label: 'hapticsLabel', desc: 'hapticsDesc', icon: 'target' },
];
const access: ToggleDef[] = [{ key: 'reducedMotion', label: 'reducedMotion', desc: 'reducedMotionDesc', icon: 'clock' }];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const settings = useGame((s) => s.settings);
  const setSetting = useGame((s) => s.setSetting);
  const playerName = useGame((s) => s.playerName);
  const setPlayerName = useGame((s) => s.setPlayerName);
  const resetProgress = useGame((s) => s.resetProgress);
  const solvedCount = useGame((s) => Object.keys(s.solved).length);
  const threads = useGame((s) => s.threads);
  const [confirming, setConfirming] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = settings.reducedMotion;
  const enter = (i: number) => (reduced ? undefined : FadeInDown.delay(60 + i * stagger).springify().stiffness(springSoft.stiffness).damping(springSoft.damping));

  const group = (defs: ToggleDef[]) =>
    defs.map(({ key, label, desc, icon }, i) => (
      <View key={key} style={i > 0 && styles.divider}>
        <ToggleRow label={t(label)} description={t(desc)} icon={icon} value={settings[key] as boolean} onChange={(v) => setSetting(key, v as never)} />
      </View>
    ));

  const initial = (playerName.trim()[0] ?? '?').toUpperCase();

  return (
    <View style={styles.root}>
      <AmbientNet intensity={0.35} />
      <ScreenHeader title={t('settings')} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 36 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          <Animated.View entering={enter(0)}>
            <Section title={t('sectionProfile')}>
              <Surface style={styles.profile}>
                <View style={styles.avatar}>
                  <AppText variant="headline" color={colors.onGold}>
                    {playerName.trim() ? initial : ''}
                  </AppText>
                  {!playerName.trim() && <Icon name="user" size={24} color={colors.onGold} strokeWidth={2.2} />}
                </View>
                <View style={styles.flex}>
                  <AppText variant="label" color={colors.mistDim}>
                    {t('playerName')}
                  </AppText>
                  <TextInput
                    value={playerName}
                    onChangeText={setPlayerName}
                    placeholder={t('playerNamePlaceholder')}
                    placeholderTextColor={colors.mistFaint}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    style={[styles.input, focused && styles.inputFocused]}
                    maxLength={24}
                    autoCorrect={false}
                    returnKeyType="done"
                    accessibilityLabel={t('playerName')}
                    accessibilityHint={t('playerNameHint')}
                  />
                  <AppText variant="caption" color={colors.mistFaint}>
                    {t('playerNameHint')}
                  </AppText>
                </View>
              </Surface>
            </Section>
          </Animated.View>

          <Animated.View entering={enter(1)}>
            <Section title={t('sectionProgress')}>
              <Surface tone="glass" style={styles.progress}>
                <View style={styles.progressRow}>
                  <Icon name="knot" size={18} color={colors.gold} strokeWidth={2} />
                  <AppText variant="bodyStrong" style={styles.flex}>
                    {t('statUntied')}
                  </AppText>
                  <AppText variant="bodyStrong" color={colors.mistDim}>
                    {solvedCount} / {availableLevelIds.length}
                  </AppText>
                </View>
                <ProgressBar value={availableLevelIds.length ? solvedCount / availableLevelIds.length : 0} />
                <View style={styles.progressRow}>
                  <Icon name="spool" size={18} color={colors.gold} strokeWidth={2} />
                  <AppText variant="bodyStrong" style={styles.flex}>
                    {t('threads')}
                  </AppText>
                  <AppText variant="bodyStrong" color={colors.mistDim}>
                    {threads}
                  </AppText>
                </View>
              </Surface>
            </Section>
          </Animated.View>

          <Animated.View entering={enter(2)}>
            <Section title={t('sectionSoundFeel')}>
              <Surface tone="glass" style={styles.list}>
                {group(soundFeel)}
              </Surface>
            </Section>
          </Animated.View>

          <Animated.View entering={enter(3)}>
            <Section title={t('sectionAccess')}>
              <Surface tone="glass" style={styles.list}>
                {group(access)}
              </Surface>
            </Section>
          </Animated.View>

          <Animated.View entering={enter(4)}>
            <Section title={t('sectionDanger')}>
              <Surface tone="glass" style={styles.danger}>
                <AppText variant="caption" color={colors.mistDim}>
                  {t('resetDesc')}
                </AppText>
                <Button label={t('resetProgress')} kind="secondary" size="md" iconName="restart" onPress={() => setConfirming(true)} />
              </Surface>
            </Section>
          </Animated.View>

          <AppText variant="caption" center color={colors.mistFaint} style={styles.footer}>
            MindJaal
          </AppText>
        </View>
      </ScrollView>

      {confirming && (
        <Dialog title={t('resetConfirmTitle')} body={t('resetConfirmBody')} icon="restart" tone="rose" onDismiss={() => setConfirming(false)}>
          <View style={styles.dialogActions}>
            <Button label={t('cancel')} kind="secondary" size="md" onPress={() => setConfirming(false)} style={styles.flex} />
            <Button
              label={t('reset')}
              kind="danger"
              size="md"
              onPress={() => {
                resetProgress();
                setConfirming(false);
              }}
              style={styles.flex}
            />
          </View>
        </Dialog>
      )}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="label" color={colors.mistDim} style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  body: { paddingHorizontal: 20, paddingTop: 8 },
  column: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', gap: 22 },
  flex: { flex: 1 },
  section: { gap: 10 },
  sectionTitle: { paddingLeft: 4 },
  list: { paddingVertical: 4, paddingHorizontal: 16 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gold,
    backgroundImage: 'linear-gradient(135deg, #FFE38E 0%, #F2C14E 50%, #E0A03A 100%)',
  },
  input: {
    height: 46,
    marginVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.stroke,
    backgroundColor: 'rgba(0,0,0,0.22)',
    paddingHorizontal: 14,
    color: colors.mist,
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
  },
  inputFocused: { borderColor: colors.gold },
  progress: { gap: 12 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  danger: { gap: 12 },
  dialogActions: { flexDirection: 'row', gap: 12, marginTop: 10 },
  footer: { marginTop: 4 },
});
