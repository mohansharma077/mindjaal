import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { isLevelPlayable } from '../../game/progression';
import { ChapterIntro } from '../../level/ChapterIntro';
import { LevelScreen, MissingLevel } from '../../level/LevelScreen';
import { availableLevelIds, getLevel } from '../../levels';
import { solvedSet, useGame } from '../../state/store';

export default function LevelRoute() {
  const { id, daily } = useLocalSearchParams<{ id: string; daily?: string }>();
  const levelId = Number(id);
  const level = getLevel(levelId);
  const solved = useGame((s) => s.solved);
  const unlockAll = useGame((s) => s.debug.unlockAll);
  const introsSeen = useGame((s) => s.introsSeen);
  const markIntroSeen = useGame((s) => s.markIntroSeen);
  if (!level) return <MissingLevel />;
  if (!isLevelPlayable(levelId, solvedSet(solved), availableLevelIds, unlockAll)) return <Redirect href="/map" />;
  // Spindle introduces each chapter the first time any of its levels is opened.
  if (!introsSeen.includes(level.chapter)) return <ChapterIntro chapter={level.chapter} onDone={() => markIntroSeen(level.chapter)} />;
  // `key` remounts the screen when Next replaces one level with another.
  return <LevelScreen key={levelId} level={level} daily={daily === '1'} />;
}
