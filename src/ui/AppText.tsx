import React from 'react';
import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';
import { colors, fonts } from '../theme';

/**
 * The type scale. Sora for display and numbers, Inter for reading.
 * hero 40 · display 26 · headline 22 · title 18 · body 16 · caption 13 · label 11 · stat (numbers).
 */
type Variant = 'hero' | 'display' | 'headline' | 'title' | 'body' | 'bodyStrong' | 'label' | 'caption' | 'stat';

const base: Record<Variant, TextStyle> = {
  hero: { fontFamily: fonts.displayHeavy, fontSize: 40, lineHeight: 46, letterSpacing: -1 },
  display: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  headline: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  title: { fontFamily: fonts.displaySemi, fontSize: 18, lineHeight: 24, letterSpacing: -0.1 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase' },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  stat: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
};

interface Props extends TextProps {
  variant?: Variant;
  color?: string;
  center?: boolean;
}

export function AppText({ variant = 'body', color = colors.mist, center, style, ...rest }: Props) {
  const v = base[variant];
  return (
    <Text
      {...rest}
      style={[
        v,
        { color },
        center && styles.center,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
