import { Canvas, Circle, Group, Path } from '@shopify/react-native-skia';
import React from 'react';
import { colors } from '../theme';
import { circles, filled, strokes, type IconName } from './iconPaths';

export type { IconName } from './iconPaths';

interface Props {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

/** Hand-drawn line icons on a 24×24 grid, drawn with Skia on phones (see Icon.web.tsx for the web). */
export function Icon({ name, size = 24, color = colors.mist, strokeWidth = 1.8 }: Props) {
  const scale = size / 24;
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Group transform={[{ scale }]}>
        {strokes[name].map((d, i) => (
          <Path key={i} path={d} color={color} style={filled[name] ? 'fill' : 'stroke'} strokeWidth={strokeWidth} strokeCap="round" strokeJoin="round" />
        ))}
        {(circles[name] ?? []).map(([cx, cy, r, fill], i) => (
          <Circle key={`c${i}`} cx={cx} cy={cy} r={r} color={color} style={fill ? 'fill' : 'stroke'} strokeWidth={strokeWidth} />
        ))}
      </Group>
    </Canvas>
  );
}
