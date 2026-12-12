import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { colors, gradients, radius, shadows, type ChapterId } from '../theme';

type Tone = 'glass' | 'raised' | 'chapter' | 'gold';

interface Props extends ViewProps {
  /** glass: quiet panel · raised: card with depth · chapter: tinted by a chapter hue · gold: highlighted. */
  tone?: Tone;
  chapter?: ChapterId;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * The one card used across the app. Layered glass over the animated night:
 * a soft gradient fill, a hairline border that's brighter on top (light from
 * above), rounded 24 corners and a low shadow.
 */
export function Surface({ tone = 'raised', chapter = 1, padded = true, style, children, ...rest }: Props) {
  return (
    <View {...rest} style={[styles.base, toneStyle(tone, chapter), padded && styles.padded, style]}>
      {children}
    </View>
  );
}

function toneStyle(tone: Tone, chapter: ChapterId): ViewStyle {
  switch (tone) {
    case 'glass':
      return { backgroundColor: colors.surface, borderColor: colors.stroke };
    case 'chapter':
      return { backgroundImage: gradients.chapter(chapter), backgroundColor: colors.indigo, borderColor: colors.strokeHi, boxShadow: shadows.card } as ViewStyle;
    case 'gold':
      return { backgroundImage: gradients.surface, backgroundColor: colors.indigo, borderColor: colors.goldSoft, boxShadow: shadows.goldSoft } as ViewStyle;
    default:
      return { backgroundImage: gradients.surface, backgroundColor: colors.indigo, borderColor: colors.strokeHi, boxShadow: shadows.card } as ViewStyle;
  }
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
    overflow: 'visible',
  },
  padded: { padding: 18 },
});
