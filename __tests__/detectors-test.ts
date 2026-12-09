import { BlowDetector, FlipDetector, meterLevel, ShakeDetector, TiltFilter, WiggleCounter, type Accel } from '../src/game/detectors';

const upright = (t: number): Accel => ({ x: 0, y: -1, z: 0, t });
const flipped = (t: number): Accel => ({ x: 0, y: 1, z: 0, t });

describe('ShakeDetector', () => {
  it('detects three alternating jolts within a second', () => {
    const d = new ShakeDetector();
    const out = [
      d.push({ x: 2.6, y: -1, z: 0, t: 0.0 }),
      d.push({ x: -2.6, y: -1, z: 0, t: 0.15 }),
      d.push({ x: 2.6, y: -1, z: 0, t: 0.3 }),
    ];
    expect(out).toEqual([false, false, true]);
  });

  it('ignores calm handling and slow jolts', () => {
    const d = new ShakeDetector();
    for (let i = 0; i < 60; i++) expect(d.push({ x: 0.2 * Math.sin(i), y: -1, z: 0.1, t: i / 30 })).toBe(false);
    expect(d.push({ x: 2.6, y: -1, z: 0, t: 3 })).toBe(false);
    expect(d.push({ x: -2.6, y: -1, z: 0, t: 4.5 })).toBe(false);
    expect(d.push({ x: 2.6, y: -1, z: 0, t: 6 })).toBe(false);
  });

  it('does not count one long push as several jolts', () => {
    const d = new ShakeDetector();
    for (let i = 0; i < 10; i++) expect(d.push({ x: 2.8, y: -1, z: 0, t: i * 0.02 })).toBe(false);
  });
});

describe('FlipDetector', () => {
  it('fires once after being held upside down, then on return', () => {
    const d = new FlipDetector();
    for (let i = 0; i < 10; i++) expect(d.push(upright(i * 0.05))).toBeNull();
    const events: (string | null)[] = [];
    for (let i = 0; i < 20; i++) events.push(d.push(flipped(1 + i * 0.05)));
    expect(events.filter((e) => e === 'flip')).toHaveLength(1);
    expect(d.push(upright(3))).toBe('upright');
  });

  it('ignores a brief flick', () => {
    const d = new FlipDetector();
    d.push(upright(0));
    expect(d.push(flipped(1))).toBeNull();
    expect(d.push(flipped(1.1))).toBeNull();
    expect(d.push(upright(1.2))).toBeNull();
    expect(d.push(flipped(1.3))).toBeNull();
  });

  it('calibrates to a platform that reports upright as +1', () => {
    const d = new FlipDetector();
    for (let i = 0; i < 5; i++) d.push({ x: 0, y: 1, z: 0, t: i * 0.05 });
    let fired = false;
    for (let i = 0; i < 20; i++) if (d.push({ x: 0, y: -1, z: 0, t: 1 + i * 0.05 }) === 'flip') fired = true;
    expect(fired).toBe(true);
  });
});

describe('TiltFilter', () => {
  it('smooths towards the tilt and stays quiet when still', () => {
    const f = new TiltFilter();
    let last = null;
    for (let i = 0; i < 40; i++) last = f.push({ x: 0.6, y: -0.8, z: 0, t: i / 30 }) ?? last;
    expect(f.x).toBeCloseTo(0.6, 2);
    expect(last).not.toBeNull();
    expect(f.push({ x: 0.6, y: -0.8, z: 0, t: 2 })).toBeNull();
  });
});

describe('BlowDetector', () => {
  it('detects a sustained loud burst', () => {
    const d = new BlowDetector();
    for (let i = 0; i < 20; i++) expect(d.push(0.15, i * 0.05)).toBeNull();
    let hit: number | null = null;
    for (let i = 0; i < 10; i++) hit = d.push(0.9, 1 + i * 0.05) ?? hit;
    expect(hit).toBeCloseTo(0.9);
  });

  it('ignores short pops and talking', () => {
    const d = new BlowDetector();
    const speech = [0.8, 0.3, 0.85, 0.2, 0.75, 0.35, 0.8, 0.25];
    speech.forEach((l, i) => expect(d.push(l, i * 0.1)).toBeNull());
  });

  it('converts dBFS metering to 0..1', () => {
    expect(meterLevel(-160)).toBe(0);
    expect(meterLevel(0)).toBe(1); // 0 dBFS is full scale: a blow often clips
    expect(meterLevel(-30)).toBeCloseTo(0.5);
    expect(meterLevel(-3)).toBeCloseTo(0.95);
    expect(meterLevel(0.7)).toBe(0.7);
    expect(meterLevel(undefined)).toBe(0);
  });
});

describe('WiggleCounter', () => {
  it('counts quick alternating swipes and resets after a pause', () => {
    const w = new WiggleCounter();
    expect(w.stroke(60, 0)).toBe(1);
    expect(w.stroke(-60, 0.2)).toBe(2);
    expect(w.stroke(60, 0.4)).toBe(3);
    expect(w.stroke(10, 0.5)).toBe(3); // too small
    expect(w.stroke(-60, 2)).toBe(1); // too late
  });
});

describe('swipeSpeed', () => {
  const { swipeSpeed } = require('../src/game/detectors');
  it('uses the release velocity or the average speed, whichever is higher', () => {
    expect(swipeSpeed(1500, 0, 10, 0, 1000)).toBe(1500);
    expect(swipeSpeed(0, 0, 300, 0, 160)).toBeCloseTo(1875);
    expect(swipeSpeed(0, 0, 300, 0, 0)).toBe(0);
  });
});
