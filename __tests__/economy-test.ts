import { buyHint, HINT_COSTS, REWARDS, solveReward, START_THREADS } from '../src/game/economy';

describe('hint economy', () => {
  it('starts the player with 5 Threads and prices tiers 1/2/3', () => {
    expect(START_THREADS).toBe(5);
    expect(HINT_COSTS).toEqual([1, 2, 3]);
    expect(REWARDS.rewardedAd).toBe(3);
  });

  it('reveals tiers strictly in order', () => {
    expect(buyHint(10, 0, 2)).toEqual({ ok: false, reason: 'locked' });
    expect(buyHint(10, 0, 3)).toEqual({ ok: false, reason: 'locked' });
    const t1 = buyHint(10, 0, 1);
    expect(t1).toEqual({ ok: true, balance: 9, revealed: 1, spent: 1 });
    const t2 = buyHint(9, 1, 2);
    expect(t2).toEqual({ ok: true, balance: 7, revealed: 2, spent: 2 });
    const t3 = buyHint(7, 2, 3);
    expect(t3).toEqual({ ok: true, balance: 4, revealed: 3, spent: 3 });
  });

  it('never charges twice for an owned tier', () => {
    expect(buyHint(10, 2, 1)).toEqual({ ok: false, reason: 'owned' });
    expect(buyHint(10, 2, 2)).toEqual({ ok: false, reason: 'owned' });
  });

  it('refuses when the player cannot afford it', () => {
    expect(buyHint(0, 0, 1)).toEqual({ ok: false, reason: 'insufficient' });
    expect(buyHint(2, 2, 3)).toEqual({ ok: false, reason: 'insufficient' });
  });

  it('supports free hint levels', () => {
    expect(buyHint(0, 2, 3, true)).toEqual({ ok: true, balance: 0, revealed: 3, spent: 0 });
  });

  it('rewards first solves, first tries and the daily trap', () => {
    expect(solveReward({ firstSolve: true, firstTry: false, dailyFirstToday: false })).toBe(1);
    expect(solveReward({ firstSolve: true, firstTry: true, dailyFirstToday: false })).toBe(2);
    expect(solveReward({ firstSolve: true, firstTry: true, dailyFirstToday: true })).toBe(4);
    // replays pay nothing except the daily bonus
    expect(solveReward({ firstSolve: false, firstTry: true, dailyFirstToday: false })).toBe(0);
    expect(solveReward({ firstSolve: false, firstTry: false, dailyFirstToday: true })).toBe(2);
  });
});
