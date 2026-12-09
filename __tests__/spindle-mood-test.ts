import { DOZE_AFTER_MS, GIGGLE_MS, moodAfterWrong, moodDuration, POINT_EVERY, POINT_MS } from '../src/game/spindleMood';

describe('Spindle moods', () => {
  it('giggles at wrong taps and points at the hint every third one', () => {
    expect(moodAfterWrong(1)).toBe('giggle');
    expect(moodAfterWrong(2)).toBe('giggle');
    expect(moodAfterWrong(POINT_EVERY)).toBe('point');
    expect(moodAfterWrong(POINT_EVERY + 1)).toBe('giggle');
    expect(moodAfterWrong(POINT_EVERY * 2)).toBe('point');
  });

  it('reactions are short; sleep and cheer last until something happens', () => {
    expect(moodDuration('giggle')).toBe(GIGGLE_MS);
    expect(moodDuration('point')).toBe(POINT_MS);
    expect(moodDuration('sleep')).toBeNull();
    expect(moodDuration('cheer')).toBeNull();
    expect(moodDuration('calm')).toBeNull();
  });

  it('dozes only after a long quiet spell', () => {
    expect(DOZE_AFTER_MS).toBeGreaterThanOrEqual(20_000);
  });
});
