import { chapterOf, isChapterUnlocked, isLevelPlayable, levelAfter, nextLevel, solvedInChapter } from '../src/game/progression';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const ALL = range(1, 50);

describe('unlock rules', () => {
  it('maps levels to chapters', () => {
    expect(chapterOf(1)).toBe(1);
    expect(chapterOf(10)).toBe(1);
    expect(chapterOf(11)).toBe(2);
    expect(chapterOf(50)).toBe(5);
  });

  it('always opens chapter 1', () => {
    expect(isChapterUnlocked(1, new Set())).toBe(true);
    expect(isChapterUnlocked(2, new Set())).toBe(false);
  });

  it('opens the next chapter at 7 of 10', () => {
    expect(isChapterUnlocked(2, new Set(range(1, 6)))).toBe(false);
    expect(isChapterUnlocked(2, new Set(range(1, 7)))).toBe(true);
    expect(solvedInChapter(1, new Set([1, 3, 5, 11]))).toBe(3);
  });

  it('requires the whole chain of chapters', () => {
    // 7 solved in chapter 2 but chapter 2 itself is locked
    expect(isChapterUnlocked(3, new Set(range(11, 17)))).toBe(false);
    expect(isChapterUnlocked(3, new Set([...range(1, 7), ...range(11, 17)]))).toBe(true);
  });

  it('only lets implemented levels in open chapters be played', () => {
    const available = range(1, 10);
    expect(isLevelPlayable(5, new Set(), available)).toBe(true);
    expect(isLevelPlayable(11, new Set(range(1, 10)), available)).toBe(false); // not woven yet
    expect(isLevelPlayable(12, new Set(range(1, 7)), ALL)).toBe(true);
    expect(isLevelPlayable(12, new Set(), ALL, true)).toBe(true); // debug unlock-all
  });

  it('picks the lowest unsolved playable level as next', () => {
    expect(nextLevel(new Set(), ALL)).toBe(1);
    expect(nextLevel(new Set([1, 2, 4]), ALL)).toBe(3);
    // chapter 1 has 3 unsolved but chapter 2 is locked: next stays in chapter 1
    expect(nextLevel(new Set(range(1, 6)), ALL)).toBe(7);
    expect(nextLevel(new Set(range(1, 10)), range(1, 10))).toBeNull();
    expect(levelAfter(3, range(1, 10))).toBe(4);
    expect(levelAfter(10, range(1, 10))).toBeNull();
  });
});
