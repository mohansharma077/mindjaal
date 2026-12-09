/* global jest */
require('react-native-gesture-handler/jestSetup');
require('@shopify/react-native-skia/jestSetup');
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({ play() {}, seekTo: () => Promise.resolve(), setPlaybackRate() {}, volume: 1 }),
  setAudioModeAsync: () => Promise.resolve(),
}));
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
// Unit tests only import level modules (no rendering), so a light stub of
// Reanimated is enough: every export is a harmless function.
jest.mock('react-native-reanimated', () => {
  const noop = () => ({ value: 0, modify() {} });
  const Easing = new Proxy({}, { get: () => () => () => 0 });
  const Animated = { View: 'View', createAnimatedComponent: (c) => c };
  return new Proxy(
    { __esModule: true, default: Animated, Easing },
    { get: (target, key) => (key in target ? target[key] : noop) },
  );
});
