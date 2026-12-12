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

/**
 * Web renderer for our icons: plain inline SVG. Browsers allow only ~16 WebGL
 * contexts per page, and every Skia canvas takes one, so icons can't be Skia here.
 */
export function Icon({ name, size = 24, color = colors.mist, strokeWidth = 1.8 }: Props) {
  return React.createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', style: { display: 'block', pointerEvents: 'none', flexShrink: 0 }, 'aria-hidden': true },
    ...strokes[name].map((d, i) =>
      React.createElement('path', {
        key: i,
        d,
        fill: filled[name] ? color : 'none',
        stroke: color,
        strokeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }),
    ),
    ...(circles[name] ?? []).map(([cx, cy, r, fill], i) =>
      React.createElement('circle', { key: `c${i}`, cx, cy, r, fill: fill ? color : 'none', stroke: fill ? 'none' : color, strokeWidth }),
    ),
  );
}
