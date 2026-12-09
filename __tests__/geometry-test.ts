import { countCrossings, recogniseRectangle, segmentsCross, type Pt } from '../src/game/geometry';

describe('planarity checker', () => {
  it('detects proper crossings only', () => {
    expect(segmentsCross(0, 0, 10, 10, 0, 10, 10, 0)).toBe(true);
    expect(segmentsCross(0, 0, 10, 0, 0, 5, 10, 5)).toBe(false); // parallel
    expect(segmentsCross(0, 0, 10, 10, 10, 10, 20, 0)).toBe(false); // shared endpoint
  });

  it('counts crossings and flags crossing edges', () => {
    // square with both diagonals: diagonals cross once
    const xs = [0, 10, 10, 0];
    const ys = [0, 0, 10, 10];
    const edges = [0, 1, 1, 2, 2, 3, 3, 0, 0, 2, 1, 3];
    const flags: number[] = [];
    expect(countCrossings(xs, ys, edges, flags)).toBe(1);
    expect(flags).toEqual([0, 0, 0, 0, 1, 1]);
    // adjacent edges never count
    expect(countCrossings(xs, ys, [0, 1, 1, 2, 2, 3])).toBe(0);
  });
});

function rect(x: number, y: number, w: number, h: number, step = 6): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= w; i += step) pts.push({ x: x + i, y });
  for (let i = 0; i <= h; i += step) pts.push({ x: x + w, y: y + i });
  for (let i = 0; i <= w; i += step) pts.push({ x: x + w - i, y: y + h });
  for (let i = 0; i <= h; i += step) pts.push({ x, y: y + h - i });
  return pts;
}

describe('rectangle recogniser (Caged Bird)', () => {
  it('accepts a hand-drawn rectangle with wobble', () => {
    const pts = rect(100, 200, 80, 120).map((p, i) => ({ x: p.x + Math.sin(i) * 2, y: p.y + Math.cos(i) * 2 }));
    const box = recogniseRectangle(pts);
    expect(box).not.toBeNull();
    expect(box!.w).toBeGreaterThan(75);
  });

  it('rejects circles, lines and tiny shapes', () => {
    const circle: Pt[] = Array.from({ length: 60 }, (_, i) => ({ x: 150 + 50 * Math.cos((i / 59) * Math.PI * 2), y: 300 + 50 * Math.sin((i / 59) * Math.PI * 2) }));
    expect(recogniseRectangle(circle)).toBeNull();
    const line: Pt[] = Array.from({ length: 30 }, (_, i) => ({ x: 100 + i * 5, y: 200 }));
    expect(recogniseRectangle(line)).toBeNull();
    expect(recogniseRectangle(rect(0, 0, 20, 20, 2))).toBeNull();
  });

  it('rejects an open U shape', () => {
    const u = rect(100, 200, 100, 100).slice(0, 40);
    expect(recogniseRectangle(u)).toBeNull();
  });
});
