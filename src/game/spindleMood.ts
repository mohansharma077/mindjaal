/**
 * How Spindle reacts while you play. Pure rules, so they can be unit-tested;
 * `useSpindleMood` in the level screen turns them into timers.
 */
export type SpindleMood = 'calm' | 'giggle' | 'cheer' | 'sleep' | 'point';

/** No touch for this long and Spindle nods off. */
export const DOZE_AFTER_MS = 25_000;
/** How long a giggle lasts before she settles again. */
export const GIGGLE_MS = 1400;
/** How long she points up at the hint button. */
export const POINT_MS = 2600;
/** Every this-many wrong taps she points at the hint instead of laughing. */
export const POINT_EVERY = 3;

/** The reaction to a wrong tap, given how many wrong taps there have been on this level. */
export function moodAfterWrong(wrongCount: number): SpindleMood {
  return wrongCount > 0 && wrongCount % POINT_EVERY === 0 ? 'point' : 'giggle';
}

/** How long a mood lasts before Spindle goes back to calm (null: until something else happens). */
export function moodDuration(mood: SpindleMood): number | null {
  if (mood === 'giggle') return GIGGLE_MS;
  if (mood === 'point') return POINT_MS;
  return null;
}
