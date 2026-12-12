/** Icon shapes on a 24×24 grid, shared by the Skia (phone) and SVG (web) renderers. */
export type IconName =
  | 'back' | 'pause' | 'sound' | 'muted' | 'hint' | 'settings' | 'spool' | 'close' | 'lock' | 'play' | 'flame' | 'star' | 'plane' | 'battery'
  | 'map' | 'chevron' | 'check' | 'target' | 'clock' | 'sparkle' | 'knot' | 'restart' | 'home' | 'share' | 'user';

export const strokes: Record<IconName, string[]> = {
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
  // a constellation of three knots joined by thread
  map: ['M5 18 L10 7 L19 11', 'M10 7 L14 19', 'M5 18 L14 19'],
  chevron: ['M9 5 L16 12 L9 19'],
  check: ['M5 12.5 L10 17 L19 7'],
  target: ['M12 2.5 L12 6', 'M12 18 L12 21.5', 'M2.5 12 L6 12', 'M18 12 L21.5 12'],
  clock: ['M12 7 L12 12 L15.5 14'],
  sparkle: ['M12 3 Q13 11 21 12 Q13 13 12 21 Q11 13 3 12 Q11 11 12 3 Z'],
  knot: ['M4 12 C8 4 16 20 20 12', 'M4 12 C8 20 16 4 20 12'],
  restart: ['M5 12 A7 7 0 1 0 8 6.2', 'M4.5 3.5 L8 6.2 L5 9.2'],
  home: ['M4 11 L12 4 L20 11', 'M6.5 9 L6.5 20 L17.5 20 L17.5 9', 'M10 20 L10 14 L14 14 L14 20'],
  share: ['M12 4 L12 15', 'M7.5 8 L12 3.5 L16.5 8', 'M5 12 L5 20 L19 20 L19 12'],
  user: ['M5 20 C5 15 8 13.5 12 13.5 C16 13.5 19 15 19 20'],
};

/** Extra circles per icon: [cx, cy, r, filled]. */
export const circles: Partial<Record<IconName, [number, number, number, boolean][]>> = {
  settings: [[12, 12, 3.2, false]],
  map: [[5, 18, 1.9, true], [10, 7, 1.9, true], [19, 11, 1.9, true], [14, 19, 1.9, true]],
  target: [[12, 12, 6, false], [12, 12, 1.8, true]],
  clock: [[12, 12, 8.5, false]],
  user: [[12, 8, 3.6, false]],
};

/** Icons whose path is filled as well as stroked. */
export const filled: Partial<Record<IconName, boolean>> = { sparkle: true };
