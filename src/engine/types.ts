import type { ComponentType, ReactNode } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import type { ChapterId } from '../theme';
import type { Localized } from '../i18n';
import type { HapticsApi } from '../services/haptics';
import type { Sfx } from '../services/audio';
import type { Emitter } from './emitter';
import type { DeviceEvents, GameUiElement, GameUiEvents } from './events';
import type { Pt } from '../game/geometry';

export type Capability =
  | 'touch'
  | 'drag'
  | 'multitouch'
  | 'pinch'
  | 'draw'
  | 'accelerometer'
  | 'light'
  | 'proximity'
  | 'mic'
  | 'lifecycle'
  | 'charger'
  | 'airplaneMode'
  | 'darkMode'
  | 'volumeKeys'
  | 'orientation'
  | 'screenshot'
  | 'notifications'
  | 'gameUi'
  | 'patience';

export interface LevelHost {
  readonly levelId: number;
  /** Call once the puzzle is solved (after the level's own flourish). */
  onSolved(): void;
  /** A wrong move: rose ripple at `at` (scene-view coords), low haptic, witty line. */
  onWrong(at?: Pt, message?: string): void;
  /** A gentle, uncounted nudge shown like a wrong-tap line. */
  whisper(message: string): void;
  isSolved(): boolean;
  /** True while the scene must stand still: paused, hint open, or solved. */
  readonly frozen: SharedValue<boolean>;
  readonly reducedMotion: boolean;
  readonly haptics: HapticsApi;
  readonly audio: { play(name: Sfx, opts?: { volume?: number; rate?: number; force?: boolean }): void };
  /** Accelerometer and light streams, live while the level declares the capability. */
  readonly sensors: Emitter<Pick<DeviceEvents, 'tilt' | 'shake' | 'upsideDown' | 'light'>>;
  /** Microphone blows (the level asks for permission in context; see useMicBlow). */
  readonly mic: Emitter<Pick<DeviceEvents, 'micBlow'>>;
  readonly lifecycle: Emitter<Pick<DeviceEvents, 'background' | 'foreground'>>;
  readonly systemEvents: Emitter<DeviceEvents>;
  readonly gameUi: GameUiApi;
}

export interface GameUiApi {
  on<K extends keyof GameUiEvents>(type: K, fn: (p: GameUiEvents[K]) => boolean | void): () => void;
  rect(element: GameUiElement): { x: number; y: number; w: number; h: number } | undefined;
  /** Make the hint dialog free for this level (e.g. "The Key in the Hint"). */
  setHintFree(free: boolean): void;
  /** Extra content rendered inside the hint dialog. */
  setHintExtra(node: ReactNode | null): void;
}

export interface LevelDef {
  id: number;
  chapter: ChapterId;
  title: Localized;
  prompt: Localized;
  /** Three tiers: nudge, strong hint, full answer (+ touch-only alternative). */
  hints: [string, string, string];
  /** Short canonical answer, used in docs and tests. */
  answer: string;
  capabilities: Capability[];
  /** 3–5 witty, kind lines tied to the scene. */
  wrongLines: string[];
  /** Describes the idle animation (documentation and screenshot tests). */
  idle: string;
  /** Describes the level's custom solve flourish. */
  flourish: string;
  /** Colours one word of the prompt (matched without punctuation). Prompt words are tappable. */
  promptTint?: { word: Localized; color: string };
  /** True if the level cannot be solved without sight (noted in hint 3 for TalkBack). */
  visualOnly?: boolean;
  /** A status icon the top bar shows for this level; it can be dragged into the scene. */
  statusIcon?: 'plane' | 'battery';
  Content: ComponentType<{ host: LevelHost }>;
}
