/**
 * Stars for a solve, shown on the Solved card: a reward for cracking a trick
 * quickly, and a reason to replay. Purely for show (not saved).
 */
export type Stars = 1 | 2 | 3;

/** First try earns 3 stars, two or three tries earn 2, anything more earns 1. */
export function starsForTries(tries: number): Stars {
  if (tries <= 1) return 3;
  if (tries <= 3) return 2;
  return 1;
}

/** Deterministic pseudo-random 0..1 for particle layouts (same input, same output). */
export function rand01(n: number): number {
  'worklet';
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}
