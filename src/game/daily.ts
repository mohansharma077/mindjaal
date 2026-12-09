/**
 * Daily Trap: one level per local calendar day, rotating through every
 * playable level (solved or not), with a streak counter.
 */

/** Local-time calendar key, e.g. "2026-12-08". */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Whole days since 1970-01-01 for a day key (timezone independent). */
export function dayIndex(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function previousDayKey(key: string): string {
  const idx = dayIndex(key) - 1;
  const dt = new Date(idx * 86_400_000);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Picks today's level. Consecutive days walk through the pool in a shuffled
 * but stable order (a stride coprime with the pool size), so every level
 * comes up once per cycle and neighbours aren't repeated back to back.
 */
export function dailyLevelId(key: string, pool: readonly number[]): number | null {
  if (pool.length === 0) return null;
  const sorted = [...pool].sort((a, b) => a - b);
  const n = sorted.length;
  const stride = coprimeStride(n);
  const idx = (((dayIndex(key) * stride) % n) + n) % n;
  return sorted[idx];
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function coprimeStride(n: number): number {
  if (n <= 2) return 1;
  for (let s = 7; s < 7 + n; s++) {
    if (gcd(s, n) === 1) return s;
  }
  return 1;
}

export interface StreakState {
  streak: number;
  /** Day key of the last completed Daily Trap, or null. */
  lastDay: string | null;
}

/** Call when the player completes today's Daily Trap. */
export function completeDaily(state: StreakState, today: string): StreakState {
  if (state.lastDay === today) return state;
  if (state.lastDay !== null && state.lastDay === previousDayKey(today)) {
    return { streak: state.streak + 1, lastDay: today };
  }
  return { streak: 1, lastDay: today };
}

/** Streak to display: it is broken once a whole day is missed. */
export function visibleStreak(state: StreakState, today: string): number {
  if (state.lastDay === today || state.lastDay === previousDayKey(today)) return state.streak;
  return 0;
}
