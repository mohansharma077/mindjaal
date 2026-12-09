import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { buyHint, START_THREADS, solveReward, type BuyHintResult, type HintTier } from '../game/economy';
import { completeDaily, dayKey, type StreakState } from '../game/daily';
import { chaptersPlayed } from '../game/progression';


export interface Settings {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  reducedMotion: boolean;
  /** The in-game mute button in the level top bar (silences everything). */
  muted: boolean;
}

export interface SolvedRecord {
  /** Wrong taps + 1 on the best solve. */
  tries: number;
  firstTry: boolean;
  at: number;
}

/** The level in progress, persisted so a killed process resumes mid-level. */
export interface ActiveSession {
  levelId: number;
  wrong: number;
  daily: boolean;
}

export interface SolveOutcome {
  earned: number;
  firstSolve: boolean;
  firstTry: boolean;
  dailyCompleted: boolean;
}

export interface Data {
  threads: number;
  solved: Record<string, SolvedRecord>;
  /** Hint tiers revealed per level (0..3). */
  hints: Record<string, number>;
  settings: Settings;
  playerName: string;
  streak: StreakState;
  session: ActiveSession | null;
  onboarded: boolean;
  /** Chapters whose Spindle intro has been shown. */
  introsSeen: number[];
  debug: { unlockAll: boolean; fps: boolean };
}

interface Actions {
  recordSolve(levelId: number, wrong: number, isDaily: boolean, now?: Date): SolveOutcome;
  revealHint(levelId: number, tier: HintTier, free?: boolean): BuyHintResult;
  addThreads(n: number): void;
  setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void;
  setPlayerName(name: string): void;
  startSession(levelId: number, daily: boolean): void;
  setSessionWrong(wrong: number): void;
  clearSession(): void;
  setDebug(patch: Partial<Data['debug']>): void;
  setOnboarded(v: boolean): void;
  markIntroSeen(chapter: number): void;
  resetProgress(): void;
}

export type GameState = Data & Actions & { hydrated: boolean };

const initialData: Data = {
  threads: START_THREADS,
  solved: {},
  hints: {},
  settings: { sound: true, music: true, haptics: true, reducedMotion: false, muted: false },
  playerName: '',
  streak: { streak: 0, lastDay: null },
  session: null,
  onboarded: false,
  introsSeen: [],
  debug: { unlockAll: false, fps: false },
};

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      ...initialData,
      hydrated: false,

      recordSolve(levelId, wrong, isDaily, now = new Date()) {
        const s = get();
        const key = String(levelId);
        const prev = s.solved[key];
        const firstSolve = !prev;
        const firstTry = wrong === 0;
        const today = dayKey(now);
        const dailyCompleted = isDaily && s.streak.lastDay !== today;
        const earned = solveReward({ firstSolve, firstTry, dailyFirstToday: dailyCompleted });
        const tries = wrong + 1;
        set({
          threads: s.threads + earned,
          solved: {
            ...s.solved,
            [key]: prev && prev.tries <= tries ? prev : { tries, firstTry: firstTry || !!prev?.firstTry, at: now.getTime() },
          },
          streak: dailyCompleted ? completeDaily(s.streak, today) : s.streak,
        });
        return { earned, firstSolve, firstTry, dailyCompleted };
      },

      revealHint(levelId, tier, free = false) {
        const s = get();
        const key = String(levelId);
        const result = buyHint(s.threads, s.hints[key] ?? 0, tier, free);
        if (result.ok) set({ threads: result.balance, hints: { ...s.hints, [key]: result.revealed } });
        return result;
      },

      addThreads: (n) => set((s) => ({ threads: Math.max(0, s.threads + n) })),
      setSetting: (key, value) => set((s) => ({ settings: { ...s.settings, [key]: value } })),
      setPlayerName: (name) => set({ playerName: name.slice(0, 24) }),
      startSession: (levelId, daily) =>
        set((s) => ({
          session: s.session?.levelId === levelId ? { ...s.session, daily } : { levelId, wrong: 0, daily },
        })),
      setSessionWrong: (wrong) => set((s) => (s.session ? { session: { ...s.session, wrong } } : {})),
      clearSession: () => set({ session: null }),
      setDebug: (patch) => set((s) => ({ debug: { ...s.debug, ...patch } })),
      setOnboarded: (v) => set({ onboarded: v }),
      markIntroSeen: (chapter) => set((s) => (s.introsSeen.includes(chapter) ? {} : { introsSeen: [...s.introsSeen, chapter] })),
      resetProgress: () =>
        set((s) => ({
          ...initialData,
          // keep preferences, wipe progress
          settings: s.settings,
          playerName: s.playerName,
          onboarded: s.onboarded,
          debug: s.debug,
        })),
    }),
    {
      name: 'mindjaal-v1',
      version: 3,
      migrate: (persisted, from) => migrateSave(persisted, from) as GameState,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ hydrated: _h, ...rest }) => {
        const data: Partial<GameState> = {};
        for (const k of Object.keys(initialData) as (keyof Data)[]) (data as any)[k] = (rest as any)[k];
        return data;
      },
      onRehydrateStorage: () => () => {
        useGame.setState({ hydrated: true });
      },
    },
  ),
);

export function solvedSet(solved: Record<string, SolvedRecord>): Set<number> {
  return new Set(Object.keys(solved).map(Number));
}

/** Read settings outside React (services). */
export const getSettings = () => useGame.getState().settings;

/**
 * Upgrades a saved game from an older version. Never throws: a migration bug
 * must not cost a player their save.
 * v2 adds introsSeen (chapters already played skip Spindle's intro).
 * v3 renames the currency dhaage → threads and drops the language setting.
 */
export function migrateSave(persisted: unknown, from: number): Partial<Data> {
  const p = (persisted ?? {}) as Partial<Data> & { dhaage?: number };
  if (from < 2) {
    try {
      p.introsSeen = chaptersPlayed(Object.keys(p.solved ?? {}).map(Number));
    } catch {
      p.introsSeen = [];
    }
  }
  if (from < 3) {
    // an old balance always wins over a default one
    if (typeof p.dhaage === 'number') p.threads = p.dhaage;
    delete p.dhaage;
    if (p.settings) delete (p.settings as Partial<Data['settings']> & { language?: string }).language;
  }
  return p;
}
