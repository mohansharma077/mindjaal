import React from 'react';
import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';
import { useGame } from '../state/store';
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

/** Devanagari needs its own face; Sora and Inter have no Hindi glyphs. */
const deva: Record<Variant, string> = {
  hero: fonts.devaSemi,
  display: fonts.devaSemi,
  title: fonts.devaSemi,
  body: fonts.deva,
  bodyStrong: fonts.devaSemi,
  label: fonts.devaSemi,
  caption: fonts.deva,
};

interface Props extends TextProps {
  variant?: Variant;
  color?: string;
  /** Force the Latin face (e.g. the MindJaal logo, numbers). */
  latin?: boolean;
  center?: boolean;
}

export function AppText({ variant = 'body', color = colors.mist, latin, center, style, ...rest }: Props) {
  const lang = useGame((s) => s.settings.language);
  const useDeva = lang === 'hi' && !latin;
  const v = base[variant];
  return (
    <Text
      {...rest}
      style={[
        v,
        { color },
        useDeva && {
          fontFamily: deva[variant],
          letterSpacing: 0,
          lineHeight: (v.lineHeight ?? 20) * 1.25,
          textTransform: 'none',
        },
        center && styles.center,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
