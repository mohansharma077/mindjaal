/**
 * Unlock rules: chapter 1 is always open; a chapter opens when 7 of the
 * previous chapter's 10 levels are solved (and that chapter is itself open).
 */
export const LEVELS_PER_CHAPTER = 10;
export const UNLOCK_THRESHOLD = 7;
export const CHAPTER_COUNT = 5;

export function chapterOf(levelId: number): number {
  return Math.ceil(levelId / LEVELS_PER_CHAPTER);
}

export function levelsInChapter(chapter: number): number[] {
  const first = (chapter - 1) * LEVELS_PER_CHAPTER + 1;
  return Array.from({ length: LEVELS_PER_CHAPTER }, (_, i) => first + i);
}

export function solvedInChapter(chapter: number, solved: ReadonlySet<number>): number {
  return levelsInChapter(chapter).filter((id) => solved.has(id)).length;
}

export function isChapterUnlocked(chapter: number, solved: ReadonlySet<number>, unlockAll = false): boolean {
  if (unlockAll || chapter <= 1) return chapter >= 1;
  return isChapterUnlocked(chapter - 1, solved) && solvedInChapter(chapter - 1, solved) >= UNLOCK_THRESHOLD;
}

/** A level is playable if it exists (is implemented) and its chapter is open. */
export function isLevelPlayable(
  levelId: number,
  solved: ReadonlySet<number>,
  available: readonly number[],
  unlockAll = false,
): boolean {
  return available.includes(levelId) && isChapterUnlocked(chapterOf(levelId), solved, unlockAll);
}

/** The knot that pulses on the map: the lowest-numbered playable, unsolved level. */
export function nextLevel(
  solved: ReadonlySet<number>,
  available: readonly number[],
  unlockAll = false,
): number | null {
  const sorted = [...available].sort((a, b) => a - b);
  for (const id of sorted) {
    if (!solved.has(id) && isLevelPlayable(id, solved, available, unlockAll)) return id;
  }
  return null;
}

/** The level after `id` in play order, or null at the end of what is available. */
export function levelAfter(id: number, available: readonly number[]): number | null {
  const sorted = [...available].sort((a, b) => a - b);
  return sorted.find((x) => x > id) ?? null;
}

/** Chapters a returning player has already been into (their intros count as seen). */
export function chaptersPlayed(solvedIds: Iterable<number>): number[] {
  return [...new Set([...solvedIds].map((id) => Math.ceil(id / 10)))].sort((a, b) => a - b);
}
