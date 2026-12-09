import * as Battery from 'expo-battery';
import * as Network from 'expo-network';
import * as ScreenCapture from 'expo-screen-capture';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Accelerometer, LightSensor } from 'expo-sensors';
import { useEffect } from 'react';
import { Appearance, AppState, Dimensions, Platform } from 'react-native';
import { deviceEvents } from '../engine/events';
import type { Capability } from '../engine/types';
import { FlipDetector, ShakeDetector, TiltFilter } from '../game/detectors';

/**
 * The device bridge: turns real sensors and system broadcasts into events on
 * the shared device bus, but only while a level that needs them is open.
 * Every listener is released when the level closes. The debug menu fires
 * the same events, so every device trick is testable on an emulator.
 */
const native = Platform.OS !== 'web';

type Stop = () => void;

function startAccelerometer(): Stop {
  if (!native) return () => {}; // mobile web needs a gesture-gated permission; use debug simulation
  let sub: { remove(): void } | null = null;
  let cancelled = false;
  const tilt = new TiltFilter();
  const shake = new ShakeDetector();
  const flip = new FlipDetector();
  Accelerometer.isAvailableAsync()
    .then((ok) => {
      if (!ok || cancelled) return;
      Accelerometer.setUpdateInterval(50);
      sub = Accelerometer.addListener((m) => {
        const a = { x: m.x, y: m.y, z: m.z, t: m.timestamp };
        const t = tilt.push(a);
        if (t) deviceEvents.emit('tilt', t);
        if (shake.push(a)) deviceEvents.emit('shake', undefined);
        if (flip.push(a) === 'flip') deviceEvents.emit('upsideDown', undefined);
      });
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    sub?.remove();
  };
}

function startLight(): Stop {
  if (Platform.OS !== 'android') return () => {};
  let sub: { remove(): void } | null = null;
  let cancelled = false;
  LightSensor.isAvailableAsync()
    .then((ok) => {
      if (!ok || cancelled) return;
      LightSensor.setUpdateInterval(200);
      sub = LightSensor.addListener((m) => deviceEvents.emit('light', { lux: m.illuminance }));
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    sub?.remove();
  };
}

function isCharging(s: Battery.BatteryState) {
  return s === Battery.BatteryState.CHARGING || s === Battery.BatteryState.FULL;
}

function startCharger(): Stop {
  if (!native) return () => {}; // web never fires battery events
  let last: boolean | null = null;
  Battery.getBatteryStateAsync()
    .then((s) => {
      last ??= isCharging(s);
    })
    .catch(() => {});
  const sub = Battery.addBatteryStateListener(({ batteryState }) => {
    const now = isCharging(batteryState);
    if (now !== last) deviceEvents.emit('powerConnected', { connected: now });
    last = now;
  });
  return () => sub.remove();
}

/** Android has no airplane-mode listener in Expo: poll while the level is open and on refocus. */
function startAirplane(): Stop {
  if (Platform.OS !== 'android') return () => {};
  let last: boolean | null = null;
  let alive = true;
  const check = () => {
    Network.isAirplaneModeEnabledAsync()
      .then((on) => {
        if (!alive) return;
        if (last !== null && on !== last) deviceEvents.emit('airplaneMode', { on });
        last = on;
      })
      .catch(() => {});
  };
  check();
  const id = setInterval(check, 1000);
  // pulling down Quick Settings blurs the app; check again the moment it returns
  const sub = AppState.addEventListener('focus', check);
  const sub2 = AppState.addEventListener('change', (s) => s === 'active' && check());
  return () => {
    alive = false;
    clearInterval(id);
    sub.remove();
    sub2.remove();
  };
}

function startDarkMode(): Stop {
  const sub = Appearance.addChangeListener(({ colorScheme }) => deviceEvents.emit('darkMode', { dark: colorScheme === 'dark' }));
  return () => sub.remove();
}

/**
 * Volume keys: no Expo module reports them, so this uses react-native-volume-manager
 * (volume-change listener). It needs a development build; in Expo Go or on web
 * the module is absent and the level's touch-only path is used instead.
 */
function startVolume(): Stop {
  if (!native) return () => {};
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const vm = require('react-native-volume-manager') as typeof import('react-native-volume-manager');
    let last = -1;
    vm.getVolume()
      .then((r) => {
        if (last < 0) last = r.volume;
        volumeAtMax = r.volume >= 0.99;
      })
      .catch(() => {});
    const sub = vm.addVolumeListener((r) => {
      if (last >= 0 && r.volume > last + 0.001) deviceEvents.emit('volumeUp', undefined);
      last = r.volume;
      volumeAtMax = r.volume >= 0.99;
    });
    return () => sub.remove();
  } catch {
    volumeKeysAvailable = false;
    return () => {};
  }
}

/** True once the volume is known to be at maximum (volume up can't change it then). */
export let volumeAtMax = false;
export let volumeKeysAvailable = native;

function startOrientation(): Stop {
  if (native) ScreenOrientation.unlockAsync().catch(() => {});
  let landscape = isLandscape();
  const sub = Dimensions.addEventListener('change', () => {
    const now = isLandscape();
    if (now !== landscape) deviceEvents.emit('orientation', { landscape: now });
    landscape = now;
  });
  return () => {
    sub.remove();
    if (native) ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  };
}

export function isLandscape() {
  const { width, height } = Dimensions.get('window');
  return width > height;
}

function startScreenshot(): Stop {
  if (!native) return () => {};
  const sub = ScreenCapture.addScreenshotListener(() => deviceEvents.emit('screenshot', undefined));
  return () => sub.remove();
}

const STARTERS: Partial<Record<Capability, () => Stop>> = {
  accelerometer: startAccelerometer,
  light: startLight,
  charger: startCharger,
  airplaneMode: startAirplane,
  darkMode: startDarkMode,
  volumeKeys: startVolume,
  orientation: startOrientation,
  screenshot: startScreenshot,
  // 'mic' is started by the level itself, after its in-context permission ask
  // 'lifecycle' (background/foreground) is always on, from the root layout
};

/** Starts the real device feeds a level needs; all are released on unmount. */
export function useDeviceFeeds(capabilities: readonly Capability[]) {
  const key = capabilities.join(',');
  useEffect(() => {
    const stops = key
      .split(',')
      .map((c) => STARTERS[c as Capability]?.())
      .filter((s): s is Stop => !!s);
    return () => stops.forEach((s) => s());
  }, [key]);
}

/** Portrait everywhere except levels that ask for rotation. */
export function lockPortrait() {
  if (native) ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
}

/** One-off state reads levels use to set the scene up honestly. */
export const deviceState = {
  async charging(): Promise<boolean | null> {
    if (!native) return null;
    try {
      return isCharging(await Battery.getBatteryStateAsync());
    } catch {
      return null;
    }
  },
  async airplane(): Promise<boolean | null> {
    if (Platform.OS !== 'android') return null;
    try {
      return await Network.isAirplaneModeEnabledAsync();
    } catch {
      return null;
    }
  },
  dark(): boolean {
    return Appearance.getColorScheme() === 'dark';
  },
};
