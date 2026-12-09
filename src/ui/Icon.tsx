import { Canvas, Circle, Group, Path } from '@shopify/react-native-skia';
import React from 'react';
import { colors } from '../theme';

/** Hand-drawn line icons on a 24×24 grid, rendered with Skia. */
export type IconName = 'back' | 'pause' | 'sound' | 'muted' | 'hint' | 'settings' | 'spool' | 'close' | 'lock' | 'play' | 'flame' | 'star' | 'plane' | 'battery';

const strokes: Record<IconName, string[]> = {
  back: ['M15 5 L8 12 L15 19'],
  pause: ['M9 6 L9 18', 'M15 6 L15 18'],
  sound: ['M4 9.5 L8 9.5 L13 5 L13 19 L8 14.5 L4 14.5 Z', 'M16.5 9 Q18.5 12 16.5 15', 'M19 6.5 Q23 12 19 17.5'],
  muted: ['M4 9.5 L8 9.5 L13 5 L13 19 L8 14.5 L4 14.5 Z', 'M17 9.5 L22 14.5', 'M22 9.5 L17 14.5'],
  // A loose knot: hints untie things.
  hint: ['M5 15 C5 6 19 6 19 12 C19 18 9 18 9 12 C9 8 14 7 16 9', 'M12 19 L12 21'],
  settings: ['M12 3 L12 6', 'M12 18 L12 21', 'M3 12 L6 12', 'M18 12 L21 12', 'M5.6 5.6 L7.8 7.8', 'M16.2 16.2 L18.4 18.4', 'M5.6 18.4 L7.8 16.2', 'M16.2 7.8 L18.4 5.6'],
  spool: ['M6 5 L18 5', 'M6 19 L18 19', 'M8 5 L8 19', 'M16 5 L16 19', 'M8 9 L16 11', 'M8 12 L16 14', 'M8 15 L16 17'],
  close: ['M6 6 L18 18', 'M18 6 L6 18'],
  lock: ['M6 11 L18 11 L18 20 L6 20 Z', 'M8.5 11 L8.5 8 C8.5 3.5 15.5 3.5 15.5 8 L15.5 11'],
  play: ['M8 5 L19 12 L8 19 Z'],
  star: ['M12 3 L14.6 9 L21 9.4 L16 13.6 L17.6 20 L12 16.5 L6.4 20 L8 13.6 L3 9.4 L9.4 9 Z'],
  plane: ['M12 2.5 C13 2.5 13.4 4 13.4 6 L13.4 9.5 L21 14 L21 16 L13.4 13.6 L13.2 18.5 L15.5 20.3 L15.5 21.6 L12 20.6 L8.5 21.6 L8.5 20.3 L10.8 18.5 L10.6 13.6 L3 16 L3 14 L10.6 9.5 L10.6 6 C10.6 4 11 2.5 12 2.5 Z'],
  battery: ['M4 8 L18 8 L18 16 L4 16 Z', 'M18 10.5 L20.5 10.5 L20.5 13.5 L18 13.5', 'M10.5 9.5 L8.5 12.5 L11.5 12.5 L9.5 14.8'],
  flame: ['M12 3 C16 8 18 11 18 14 C18 18 15 21 12 21 C9 21 6 18 6 14 C6 11 9 9 10 6 C11 9 12 10 13 10 C13 8 12.5 5 12 3 Z'],
};

interface Props {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 24, color = colors.mist, strokeWidth = 1.8 }: Props) {
  const scale = size / 24;
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Group transform={[{ scale }]}>
        {strokes[name].map((d, i) => (
          <Path key={i} path={d} color={color} style="stroke" strokeWidth={strokeWidth} strokeCap="round" strokeJoin="round" />
        ))}
        {name === 'settings' && <Circle cx={12} cy={12} r={3.2} color={color} style="stroke" strokeWidth={strokeWidth} />}
      </Group>
    </Canvas>
  );
}
