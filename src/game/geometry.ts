/**
 * Geometry helpers shared by levels. Functions marked 'worklet' can also run
 * on the UI thread inside Reanimated frame callbacks.
 */
export interface Pt {
  x: number;
  y: number;
}

function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  'worklet';
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

/** True if segments AB and CD properly cross (touching at endpoints does not count). */
export function segmentsCross(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  'worklet';
  const d1 = orient(cx, cy, dx, dy, ax, ay);
  const d2 = orient(cx, cy, dx, dy, bx, by);
  const d3 = orient(ax, ay, bx, by, cx, cy);
  const d4 = orient(ax, ay, bx, by, dx, dy);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * Planarity check for a straight-line drawing.
 * @param xs node x positions, @param ys node y positions
 * @param edges flat [a0, b0, a1, b1, ...] node index pairs
 * @param out optional array filled with 1 for edges that take part in a crossing
 * @returns number of crossing edge pairs
 */
export function countCrossings(xs: readonly number[], ys: readonly number[], edges: readonly number[], out?: number[]): number {
  'worklet';
  const m = edges.length / 2;
  if (out) for (let i = 0; i < m; i++) out[i] = 0;
  let count = 0;
  for (let i = 0; i < m; i++) {
    const a = edges[i * 2];
    const b = edges[i * 2 + 1];
    for (let j = i + 1; j < m; j++) {
      const c = edges[j * 2];
      const d = edges[j * 2 + 1];
      if (a === c || a === d || b === c || b === d) continue; // adjacent edges never "cross"
      if (segmentsCross(xs[a], ys[a], xs[b], ys[b], xs[c], ys[c], xs[d], ys[d])) {
        count++;
        if (out) {
          out[i] = 1;
          out[j] = 1;
        }
      }
    }
  }
  return count;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Recognises a finger-drawn rectangle: the stroke must be (nearly) closed,
 * hug the edges of its bounding box, and visit all four corners. Circles and
 * squiggles fail the corner test.
 */
export function recogniseRectangle(points: readonly Pt[], minSize = 50): Box | null {
  if (points.length < 12) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  if (w < minSize || h < minSize) return null;
  const side = Math.min(w, h);

  // Closed: end returns near start.
  const first = points[0];
  const last = points[points.length - 1];
  if (Math.hypot(first.x - last.x, first.y - last.y) > side * 0.45) return null;

  // Hugs the edges: mean distance to the nearest bbox edge is small.
  let sum = 0;
  for (const p of points) {
    sum += Math.min(p.x - minX, maxX - p.x, p.y - minY, maxY - p.y);
  }
  if (sum / points.length > side * 0.1) return null;

  // Visits every corner.
  const corners: Pt[] = [
    { x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY },
  ];
  const reach = side * 0.15;
  for (const c of corners) {
    let hit = false;
    for (const p of points) {
      if (Math.hypot(p.x - c.x, p.y - c.y) <= reach) { hit = true; break; }
    }
    if (!hit) return null;
  }
  return { x: minX, y: minY, w, h };
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  'worklet';
  return Math.hypot(ax - bx, ay - by);
}

export function clamp(v: number, lo: number, hi: number): number {
  'worklet';
  return Math.min(hi, Math.max(lo, v));
}
