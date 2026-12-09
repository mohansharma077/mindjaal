import React from 'react';
import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';
import { colors, fonts } from '../theme';

type Variant = 'hero' | 'display' | 'title' | 'body' | 'bodyStrong' | 'label' | 'caption';

const base: Record<Variant, TextStyle> = {
  hero: { fontFamily: fonts.display, fontSize: 40, lineHeight: 46, letterSpacing: -0.5 },
  display: { fontFamily: fonts.display, fontSize: 26, lineHeight: 33, letterSpacing: -0.3 },
  title: { fontFamily: fonts.displaySemi, fontSize: 19, lineHeight: 25 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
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
