import { wiggleStroke } from '../src/game/detectors';
import { COVER_SECONDS, PALM_TOUCHES } from '../src/levels/ch3/L21ShyGhost';
import { holdingPoint, RUNWAY } from '../src/levels/ch3/L22LandPlane';
import { babyAt, BABIES, TOGETHER_MS, wokeTogether } from '../src/levels/ch3/L23Twins';
import { isUpsideDown } from '../src/levels/ch3/L24Hourglass';
import { angleForTilt, CUP, POUR_START, spoutTip } from '../src/levels/ch3/L25PourTea';
import { WIGGLES } from '../src/levels/ch3/L26AppleTree';
import { isOffScreen } from '../src/levels/ch3/L27Vampire';
import { crossesFlame } from '../src/levels/ch3/L28BirthdayCandle';
import { ROBOT } from '../src/levels/ch3/L29SleepyRobot';
import { TRAIN_LEN, visibleRange, WIDE_ZOOM } from '../src/levels/ch3/L30WakeCity';
import { rmsToLevel } from '../src/services/mic';

describe('chapter 3 mechanics', () => {
  it('Shy Ghost: a palm is three fingers held for three seconds', () => {
    expect(PALM_TOUCHES).toBe(3);
    expect(COVER_SECONDS).toBe(3);
  });

  it('Land the Plane: the holding pattern stays in the sky, above the runway', () => {
    for (let t = 0; t < 10; t += 0.25) expect(holdingPoint(t).y).toBeLessThan(RUNWAY.y - 100);
  });

  it('Twins: two touches within 300 ms wake both, slower ones do not', () => {
    expect(wokeTogether([1000, 1000 + TOGETHER_MS])).toBe(true);
    expect(wokeTogether([1000, 1000 + TOGETHER_MS + 1])).toBe(false);
    expect(wokeTogether([0, 500])).toBe(false); // one baby never touched
    expect(babyAt(BABIES[0].x, BABIES[0].y)).toBe(0);
    expect(babyAt(BABIES[1].x, BABIES[1].y)).toBe(1);
    expect(babyAt(180, 100)).toBe(-1);
  });

  it('Hourglass: only a near half-turn counts, in either direction', () => {
    expect(isUpsideDown(Math.PI)).toBe(true);
    expect(isUpsideDown(-Math.PI)).toBe(true);
    expect(isUpsideDown((160 * Math.PI) / 180)).toBe(true);
    expect(isUpsideDown((90 * Math.PI) / 180)).toBe(false);
    expect(isUpsideDown(2 * Math.PI)).toBe(false);
  });

  it('Pour the Tea: tilting either way pours, and the stream lands in the cup', () => {
    expect(angleForTilt(0)).toBe(0);
    expect(angleForTilt(0.7)).toBeGreaterThan(POUR_START);
    expect(angleForTilt(-0.7)).toBe(angleForTilt(0.7));
    // integrate the drop from the spout (same rules as the level) for the reachable angles
    for (const a of [0.6, 0.8, 1.0, 1.25]) {
      const tip = spoutTip(150, 250, a);
      const sp = 60 + (a - POUR_START) * 90;
      let x = tip.x;
      let y = tip.y;
      const vx = Math.cos(a) * sp + 30;
      let vy = Math.sin(a) * sp * 0.5;
      while (y < CUP.top) {
        vy += 900 / 120;
        x += vx / 120;
        y += vy / 120;
      }
      expect(Math.abs(x - CUP.x)).toBeLessThan(CUP.w / 2 - 4);
    }
  });

  it('Apple Tree: six alternating strokes count to six', () => {
    let s = { dir: 0, last: -10, count: 0 };
    for (let i = 0; i < WIGGLES; i++) s = wiggleStroke(s, i % 2 ? -40 : 40, i * 0.2, 26, 0.7);
    expect(s.count).toBe(WIGGLES);
    s = wiggleStroke(s, 40, 5, 26, 0.7); // after a pause it starts again
    expect(s.count).toBe(1);
  });

  it('Vampire: the sun has to reach an edge a finger can actually reach', () => {
    expect(isOffScreen(4, 100)).toBe(true);
    expect(isOffScreen(180, 6)).toBe(true);
    expect(isOffScreen(352, 200)).toBe(true);
    expect(isOffScreen(180, 300)).toBe(false);
    expect(isOffScreen(84, 110)).toBe(false); // where it starts
  });

  it('Birthday Candle: a swipe must cross the flame', () => {
    expect(crossesFlame(60, 240, 300, 230)).toBe(true);
    expect(crossesFlame(60, 240, 150, 240)).toBe(false); // stops short
    expect(crossesFlame(60, 420, 300, 420)).toBe(false); // too low
  });

  it('Sleepy Robot: the drop zone is on screen', () => {
    expect(ROBOT.x).toBeGreaterThan(0);
    expect(ROBOT.x + ROBOT.w).toBeLessThan(360);
  });

  it('Wake the City: the widened view fits the whole docked train', () => {
    const [lo, hi] = visibleRange(WIDE_ZOOM);
    const nose = 470;
    expect(nose + 14).toBeLessThan(hi);
    expect(nose - TRAIN_LEN).toBeGreaterThan(lo);
    const [plo, phi] = visibleRange(1);
    expect(phi - plo).toBeLessThan(TRAIN_LEN); // portrait: it really doesn't fit
  });

  it('microphone loudness maps RMS onto a 60 dB scale', () => {
    expect(rmsToLevel(0)).toBe(0);
    expect(rmsToLevel(1)).toBe(1);
    expect(rmsToLevel(0.001)).toBe(0);
    expect(rmsToLevel(0.0316)).toBeCloseTo(0.5, 1);
  });
});
