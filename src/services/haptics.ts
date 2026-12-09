import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { getSettings } from '../state/store';

/**
 * Haptics map (spec §8): tap → tick, drag over a thread → low tick series,
 * wrong → thud, solve → crescendo. Uses Android's native haptic constants
 * where available and falls back to the generic impact API.
 */
const enabled = () => Platform.OS !== 'web' && getSettings().haptics;

function android(type: Haptics.AndroidHaptics, fallback: () => Promise<void>) {
  if (Platform.OS === 'android') {
    Haptics.performAndroidHapticsAsync(type).catch(() => fallback().catch(() => {}));
  } else {
    fallback().catch(() => {});
  }
}

export const haptics = {
  tick() {
    if (!enabled()) return;
    android(Haptics.AndroidHaptics.Clock_Tick, () => Haptics.selectionAsync());
  },
  lowTick() {
    if (!enabled()) return;
    android(Haptics.AndroidHaptics.Segment_Frequent_Tick, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft));
  },
  click() {
    if (!enabled()) return;
    android(Haptics.AndroidHaptics.Context_Click, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },
  thud() {
    if (!enabled()) return;
    android(Haptics.AndroidHaptics.Reject, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
  },
  heavy() {
    if (!enabled()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
  },
  /** Rising pattern that peaks as the knot unties. */
  crescendo() {
    if (!enabled()) return;
    const steps: [number, Haptics.ImpactFeedbackStyle][] = [
      [0, Haptics.ImpactFeedbackStyle.Soft],
      [90, Haptics.ImpactFeedbackStyle.Light],
      [170, Haptics.ImpactFeedbackStyle.Light],
      [240, Haptics.ImpactFeedbackStyle.Medium],
      [300, Haptics.ImpactFeedbackStyle.Medium],
      [350, Haptics.ImpactFeedbackStyle.Heavy],
    ];
    steps.forEach(([ms, style]) => setTimeout(() => Haptics.impactAsync(style).catch(() => {}), ms));
    setTimeout(() => {
      if (Platform.OS === 'android') {
        Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm).catch(() => {});
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }, 420);
  },
};

export type HapticsApi = typeof haptics;
