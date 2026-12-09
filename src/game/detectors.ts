/**
 * Device-event detectors: pure, stateful filters fed raw samples.
 * The device bridge feeds them real sensor data; tests feed them recordings.
 * Accelerometer samples are in g (1 g = 9.81 m/s²), time in seconds.
 */
export interface Accel {
  x: number;
  y: number;
  z: number;
  t: number;
}

/** A shake: at least `jolts` strong, direction-alternating jolts within `window` seconds. */
export class ShakeDetector {
  private jolts: { t: number; sign: number }[] = [];
  private lastShake = -Infinity;
  constructor(
    private threshold = 1.2, // g above gravity
    private needed = 3,
    private window = 1.0,
    private cooldown = 1.0,
  ) {}

  push(a: Accel): boolean {
    const mag = Math.hypot(a.x, a.y, a.z);
    if (Math.abs(mag - 1) < this.threshold) return false;
    // the dominant horizontal axis decides the jolt's direction
    const sign = Math.sign(Math.abs(a.x) >= Math.abs(a.y) ? a.x : a.y) || 1;
    const last = this.jolts[this.jolts.length - 1];
    if (last && last.sign === sign && a.t - last.t < 0.25) return false; // same jolt, still going
    this.jolts.push({ t: a.t, sign });
    this.jolts = this.jolts.filter((j) => a.t - j.t <= this.window);
    if (this.jolts.length >= this.needed && a.t - this.lastShake > this.cooldown) {
      this.lastShake = a.t;
      this.jolts = [];
      return true;
    }
    return false;
  }
}

/**
 * Upside down: gravity points the "wrong" way along the long axis for a while.
 * Expo reports an upright phone as y ≈ −1; the first clearly upright second
 * calibrates the sign, so platforms with the opposite convention work too.
 */
export class FlipDetector {
  private sign = -1;
  private calibrated = false;
  private since: number | null = null;
  private flipped = false;
  private start: number | null = null;
  constructor(
    private hold = 0.35,
    private level = 0.65,
  ) {}

  /** Returns 'flip' once when turned upside down, 'upright' once when back. */
  push(a: Accel): 'flip' | 'upright' | null {
    if (this.start === null) this.start = a.t;
    if (!this.calibrated && a.t - this.start < 0.6 && Math.abs(a.y) > 0.8) {
      this.sign = Math.sign(a.y);
      this.calibrated = true;
    }
    const down = a.y * this.sign < -this.level;
    if (!this.flipped) {
      if (!down) {
        this.since = null;
        return null;
      }
      this.since ??= a.t;
      if (a.t - this.since >= this.hold) {
        this.flipped = true;
        this.since = null;
        return 'flip';
      }
      return null;
    }
    if (a.y * this.sign > this.level) {
      this.flipped = false;
      return 'upright';
    }
    return null;
  }
}

/** Smoothed tilt in [−1, 1] on x (left/right) and y (towards/away). Emits on real change only. */
export class TiltFilter {
  x = 0;
  y = 0;
  private sent = { x: 0, y: 0 };
  constructor(
    private alpha = 0.25,
    private step = 0.03,
  ) {}

  push(a: Accel): { x: number; y: number } | null {
    const cx = Math.max(-1, Math.min(1, a.x));
    const cy = Math.max(-1, Math.min(1, a.z));
    this.x += (cx - this.x) * this.alpha;
    this.y += (cy - this.y) * this.alpha;
    if (Math.abs(this.x - this.sent.x) < this.step && Math.abs(this.y - this.sent.y) < this.step) return null;
    this.sent = { x: this.x, y: this.y };
    return { ...this.sent };
  }
}

/**
 * Converts a recorder metering value to 0..1. expo-audio reports dBFS
 * (−160 … 0, where 0 is the loudest) on device; values in (0, 1] are
 * taken as already normalised.
 */
export function meterLevel(metering: number | undefined): number {
  if (metering === undefined || Number.isNaN(metering)) return 0;
  if (metering > 0) return Math.min(1, metering);
  return Math.max(0, Math.min(1, (metering + 60) / 60));
}

/**
 * A blow: a loud, sustained burst well above the room's noise floor.
 * Speech is too choppy and taps too short to pass the hold.
 */
export class BlowDetector {
  private floor = 0.2;
  private since: number | null = null;
  private lastBlow = -Infinity;
  constructor(
    private hold = 0.25,
    private over = 0.3,
    private min = 0.7,
    private cooldown = 1.2,
  ) {}

  /** `level` 0..1, `t` seconds. Returns the amplitude when a blow is detected. */
  push(level: number, t: number): number | null {
    const loud = level > Math.max(this.min, this.floor + this.over);
    if (!loud) {
      // adapt to the room only while quiet
      this.floor += (level - this.floor) * 0.05;
      this.since = null;
      return null;
    }
    this.since ??= t;
    if (t - this.since >= this.hold && t - this.lastBlow > this.cooldown) {
      this.lastBlow = t;
      this.since = null;
      return level;
    }
    return null;
  }
}

export interface WiggleState {
  dir: number;
  last: number;
  count: number;
}

/** One stroke of a back-and-forth wiggle (pure; safe inside worklets). */
export function wiggleStroke(s: WiggleState, dx: number, t: number, minTravel = 30, gap = 0.6): WiggleState {
  'worklet';
  if (Math.abs(dx) < minTravel) return s;
  const d = Math.sign(dx);
  let count = t - s.last > gap ? 0 : s.count;
  if (d !== s.dir || count === 0) count++;
  return { dir: d, last: t, count };
}

/** Counts fast back-and-forth swipes (touch-only stand-in for shaking). */
export class WiggleCounter {
  private dir = 0;
  private last = -Infinity;
  count = 0;
  constructor(
    private minTravel = 30,
    private gap = 0.6,
  ) {}

  /** Feed each completed stroke's horizontal travel and end time. */
  stroke(dx: number, t: number): number {
    const s = wiggleStroke({ dir: this.dir, last: this.last, count: this.count }, dx, t, this.minTravel, this.gap);
    this.dir = s.dir;
    this.last = s.last;
    this.count = s.count;
    return this.count;
  }
}

/** Milliseconds from a monotonic clock (usable inside worklets). */
export function nowMs(): number {
  'worklet';
  return performance.now();
}

/** Swipe speed in units/s: the larger of the release velocity and the average speed. */
export function swipeSpeed(vx: number, vy: number, dx: number, dy: number, ms: number): number {
  'worklet';
  const avg = ms > 0 ? (Math.hypot(dx, dy) / ms) * 1000 : 0;
  return Math.max(Math.hypot(vx, vy), avg);
}
