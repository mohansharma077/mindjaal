import { Emitter } from './emitter';

/**
 * Device and system events that levels can react to. Real detectors feed
 * this bus (Milestone 3 adds sensors/broadcasts); the debug menu can
 * simulate every one of them so device-trick levels are testable anywhere.
 */
export type DeviceEvents = {
  tilt: { x: number; y: number };
  shake: undefined;
  upsideDown: undefined;
  darkMode: { dark: boolean };
  powerConnected: { connected: boolean };
  airplaneMode: { on: boolean };
  volumeUp: undefined;
  micBlow: { amplitude: number };
  /** Ambient light in lux (Android light sensor). Near 0 when covered. */
  light: { lux: number };
  /** Window turned to landscape or back (Level 30). */
  orientation: { landscape: boolean };
  screenshot: undefined;
  background: undefined;
  foreground: undefined;
};

export type DeviceEventName = keyof DeviceEvents;

export const deviceEvents = new Emitter<DeviceEvents>();

/** Log of recent events, shown in the debug menu. */
export const deviceEventLog: { name: DeviceEventName; at: number }[] = [];
(Object.keys({
  tilt: 1, shake: 1, upsideDown: 1, darkMode: 1, powerConnected: 1, airplaneMode: 1,
  volumeUp: 1, micBlow: 1, light: 1, orientation: 1, screenshot: 1, background: 1, foreground: 1,
}) as DeviceEventName[]).forEach((name) => {
  deviceEvents.on(name, () => {
    deviceEventLog.unshift({ name, at: Date.now() });
    if (deviceEventLog.length > 12) deviceEventLog.pop();
  });
});

/** Elements of the level top bar. All are real components levels can react to. */
export type GameUiElement =
  | 'back'
  | 'badge'
  | 'logo'
  | 'logoDot'
  | 'threads'
  | 'mute'
  | 'pause'
  | 'hint'
  | 'counter'
  | 'prompt'
  /** A level-provided status icon in the top bar (plane, battery). */
  | 'status';

export type GameUiEvents = {
  press: { element: GameUiElement };
  longPress: { element: GameUiElement };
  /** Vertical swipe on an element (dy < 0 means upward). */
  swipe: { element: GameUiElement; dx: number; dy: number };
  hintOpened: undefined;
  hintClosed: undefined;
  pauseOpened: undefined;
  pauseClosed: undefined;
  muteChanged: { muted: boolean };
  /** A draggable top-bar element is being dragged (window coordinates). */
  drag: { element: GameUiElement; phase: 'start' | 'move' | 'end'; x: number; y: number };
  /** A word of the level prompt was tapped (index in the space-split prompt). */
  promptWord: { index: number; word: string; tinted: boolean };
};

export const gameUiEvents = new Emitter<GameUiEvents>();

/** Window-space rectangles of top-bar elements, kept current by onLayout. */
export const gameUiRects: Partial<Record<GameUiElement, { x: number; y: number; w: number; h: number }>> = {};
