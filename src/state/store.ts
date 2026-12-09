import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { buyHint, START_DHAAGE, solveReward, type BuyHintResult, type HintTier } from '../game/economy';
import { completeDaily, dayKey, type StreakState } from '../game/daily';
import { chaptersPlayed } from '../game/progression';

export type Language = 'en' | 'hi';

export interface Settings {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  reducedMotion: boolean;
  language: Language;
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

interface Data {
  dhaage: number;
  solved: Record<string, SolvedRecord>;
  /** Hint tiers revealed per level (0..3). */
  hints: Record<string, number>;
  settings: Settings;
  playerName: string;
  streak: StreakState;
  session: ActiveSession | null;
  onboarded: boolean;
  /** Chapters whose Makdi intro has been shown. */
  introsSeen: number[];
  debug: { unlockAll: boolean; fps: boolean };
}

interface Actions {
  recordSolve(levelId: number, wrong: number, isDaily: boolean, now?: Date): SolveOutcome;
  revealHint(levelId: number, tier: HintTier, free?: boolean): BuyHintResult;
  addDhaage(n: number): void;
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
  dhaage: START_DHAAGE,
  solved: {},
  hints: {},
  settings: { sound: true, music: true, haptics: true, reducedMotion: false, language: 'en', muted: false },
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
          dhaage: s.dhaage + earned,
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
        const result = buyHint(s.dhaage, s.hints[key] ?? 0, tier, free);
        if (result.ok) set({ dhaage: result.balance, hints: { ...s.hints, [key]: result.revealed } });
        return result;
      },

      addDhaage: (n) => set((s) => ({ dhaage: Math.max(0, s.dhaage + n) })),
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
      version: 2,
      // v2 adds introsSeen: chapters a player already played skip Makdi's intro.
      migrate: (persisted, from) => {
        const p = (persisted ?? {}) as Partial<Data>;
        if (from < 2) {
          // never let a migration bug cost a player their save
          try {
            p.introsSeen = chaptersPlayed(Object.keys(p.solved ?? {}).map(Number));
          } catch {
            p.introsSeen = [];
          }
        }
        return p as GameState;
      },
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
