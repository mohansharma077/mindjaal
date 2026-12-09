import React from 'react';
import { Text, type TextStyle } from 'react-native';
import { colors, fonts } from '../../theme';
import { Sky } from '../art';

/** The Knot chapter's violet night: every Chapter 2 scene sits on this. */
export function VioletSky() {
  return <Sky top="#1A1540" bottom="#2E2259" />;
}

export const violet = {
  paper: '#EDE6FF',
  card: '#2B2452',
  cardHi: '#3A3170',
  ink: '#1A1540',
  glow: '#A88BFF',
  grey: '#6E6A80',
  greyHi: '#8C889E',
} as const;

/**
 * Text for scene overlays (inside a SceneBox). Always Latin faces: these are
 * drawn objects in the world (signs, numbers, letters), not UI copy.
 */
export function SceneText({ children, size, color = colors.mist, weight = 'bold', style }: {
  children: React.ReactNode;
  size: number;
  color?: string;
  weight?: 'bold' | 'semi' | 'body';
  style?: TextStyle;
}) {
  const family = weight === 'bold' ? fonts.display : weight === 'semi' ? fonts.displaySemi : fonts.bodySemi;
  return (
    <Text
      allowFontScaling={false}
      style={[{ fontFamily: family, fontSize: size, lineHeight: size * 1.12, color, textAlign: 'center', includeFontPadding: false }, style]}
    >
      {children}
    </Text>
  );
}

/** Point-in-rectangle test in scene space. */
export function inRect(px: number, py: number, r: { x: number; y: number; w: number; h: number }, pad = 0): boolean {
  'worklet';
  return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
}
