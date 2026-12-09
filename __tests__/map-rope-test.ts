import { chaptersPlayed } from '../src/game/progression';
import { centreOn, chapterCenter, KNOT, knotPosition, mapThreads, WORLD } from '../src/game/mapLayout';
import { addChain, chainLength, emptyRope, pin, stepRope } from '../src/physics/rope';

describe('constellation map layout', () => {
  const pts = Array.from({ length: 50 }, (_, i) => knotPosition(i + 1));

  it('keeps every knot inside the world', () => {
    pts.forEach((p) => {
      expect(p.x).toBeGreaterThan(KNOT);
      expect(p.x).toBeLessThan(WORLD.w - KNOT);
      expect(p.y).toBeGreaterThan(KNOT);
      expect(p.y).toBeLessThan(WORLD.h - KNOT);
    });
  });

  it('never overlaps two knots', () => {
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThan(KNOT + 10);
  });

  it('puts each boss at its chapter centre and climbs upward', () => {
    for (let ch = 1; ch <= 5; ch++) expect(knotPosition(ch * 10)).toEqual(chapterCenter(ch));
    for (let ch = 1; ch < 5; ch++) expect(chapterCenter(ch + 1).y).toBeLessThan(chapterCenter(ch).y);
  });

  it('links rings, spokes and one bridge per chapter gap', () => {
    const t = mapThreads(5);
    expect(t.filter((x) => x.kind === 'bridge')).toHaveLength(4);
    expect(t.filter((x) => x.kind === 'ring')).toHaveLength(45);
    expect(t.filter((x) => x.kind === 'spoke')).toHaveLength(45);
  });

  it('centres the camera on a knot', () => {
    const p = knotPosition(15);
    const c = centreOn(p, 1, 375, 760);
    expect(c.tx + p.x).toBeCloseTo(375 / 2);
    expect(c.ty + p.y).toBeCloseTo(760 / 2);
  });

  it('counts chapters already played for intro migration', () => {
    expect(chaptersPlayed([1, 2, 10, 11, 20])).toEqual([1, 2]);
    expect(chaptersPlayed([])).toEqual([]);
  });
});

describe('verlet rope', () => {
  it('holds pinned ends and keeps its length under gravity', () => {
    const r = emptyRope();
    const first = addChain(r, 20, 0, 0, 190, 0);
    pin(r, first, 0, 0);
    pin(r, first + 19, 190, 0);
    const len0 = chainLength(r, first, first + 19);
    for (let k = 0; k < 240; k++) stepRope(r, { dt: 1 / 60, iterations: 12 });
    expect(r.x[first]).toBe(0);
    expect(r.y[first]).toBe(0);
    expect(r.x[first + 19]).toBe(190);
    // sags, but barely stretches
    expect(r.y[first + 10]).toBeGreaterThan(0);
    expect(chainLength(r, first, first + 19)).toBeLessThan(len0 * 1.06);
  });
});
