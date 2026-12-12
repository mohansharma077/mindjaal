import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../i18n';
import { colors, maxContentWidth } from '../theme';
import { AppText } from './AppText';
import { IconButton } from './Pressable';

interface Props {
  title: string;
  /** Small coloured line above the title. */
  eyebrow?: string;
  /** Right-side slot (an IconButton, a pill…). */
  right?: React.ReactNode;
  onBack?: () => void;
  /** Float over content (map) instead of taking space. */
  floating?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function goBackOrHome() {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
}

/** The standard top of every secondary screen: round back button, centred title, optional action. */
export function ScreenHeader({ title, eyebrow, right, onBack = goBackOrHome, floating, style }: Props) {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 6 }, floating && styles.floating, style]} pointerEvents="box-none">
      <View style={styles.row} pointerEvents="box-none">
        <IconButton name="back" accessibilityLabel={t('back')} onPress={onBack} />
        <View style={styles.titleBox} pointerEvents="none">
          {eyebrow ? (
            <AppText variant="label" color={colors.gold} center>
              {eyebrow}
            </AppText>
          ) : null}
          <AppText variant="title" center accessibilityRole="header" numberOfLines={1}>
            {title}
          </AppText>
        </View>
        <View style={styles.side}>{right}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingBottom: 8 },
  floating: { position: 'absolute', left: 0, right: 0, top: 0 },
  row: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: maxContentWidth + 40, alignSelf: 'center', minHeight: 52 },
  titleBox: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  side: { width: 44, alignItems: 'flex-end' },
});
