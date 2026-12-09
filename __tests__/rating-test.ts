import { rand01, starsForTries } from '../src/game/rating';

describe('solve rating', () => {
  it('rewards quick solves with more stars', () => {
    expect(starsForTries(1)).toBe(3);
    expect(starsForTries(2)).toBe(2);
    expect(starsForTries(3)).toBe(2);
    expect(starsForTries(4)).toBe(1);
    expect(starsForTries(40)).toBe(1);
  });

  it('confetti randomness is repeatable and in range', () => {
    for (let i = 0; i < 200; i++) {
      const r = rand01(i);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
      expect(rand01(i)).toBe(r);
    }
  });
});
