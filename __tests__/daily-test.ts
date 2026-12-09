import { completeDaily, dailyLevelId, dayIndex, dayKey, previousDayKey, visibleStreak } from '../src/game/daily';

describe('daily trap', () => {
  it('formats local day keys', () => {
    expect(dayKey(new Date(2026, 11, 8, 23, 59))).toBe('2026-12-08');
    expect(dayKey(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01');
  });

  it('steps back across month and year boundaries', () => {
    expect(previousDayKey('2026-03-01')).toBe('2026-02-28');
    expect(previousDayKey('2028-03-01')).toBe('2028-02-29');
    expect(previousDayKey('2027-01-01')).toBe('2026-12-31');
    expect(dayIndex('2026-12-09') - dayIndex('2026-12-08')).toBe(1);
  });

  it('rotates through every level once per cycle', () => {
    const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const start = dayIndex('2026-12-01');
    const seen = new Set<number>();
    for (let d = 0; d < pool.length; d++) {
      const date = new Date((start + d) * 86_400_000);
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
      seen.add(dailyLevelId(key, pool)!);
    }
    expect(seen.size).toBe(pool.length);
  });

  it('is stable for a given day and handles empty pools', () => {
    expect(dailyLevelId('2026-12-08', [3, 1, 2])).toBe(dailyLevelId('2026-12-08', [1, 2, 3]));
    expect(dailyLevelId('2026-12-08', [])).toBeNull();
    expect(dailyLevelId('2026-12-08', [7])).toBe(7);
  });

  it('grows, keeps and breaks streaks', () => {
    let s = { streak: 0, lastDay: null as string | null };
    s = completeDaily(s, '2026-12-08');
    expect(s).toEqual({ streak: 1, lastDay: '2026-12-08' });
    expect(completeDaily(s, '2026-12-08')).toBe(s); // same day: no change
    s = completeDaily(s, '2026-12-09');
    expect(s.streak).toBe(2);
    expect(visibleStreak(s, '2026-12-10')).toBe(2); // still alive until a full day is missed
    expect(visibleStreak(s, '2026-12-11')).toBe(0);
    s = completeDaily(s, '2026-12-11');
    expect(s.streak).toBe(1);
  });
});
