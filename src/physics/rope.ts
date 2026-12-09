/**
 * Lightweight verlet rope / particle system shared by every thread, rope and
 * net in the game. All functions are worklets: state lives in a shared value
 * and is stepped on the UI thread inside `useFrameCallback`.
 *
 * Positions are in scene units; time in seconds. Each particle has an inverse
 * mass `w` (0 = pinned). Links are distance constraints; optional "bend" links
 * (i, i+2) give a rope some stiffness so it curves instead of kinking.
 */
export interface Rope {
  x: number[];
  y: number[];
  ox: number[];
  oy: number[];
  /** Inverse mass per particle; 0 pins it. */
  w: number[];
  /** Flat [i, j, i, j, …] distance links. */
  links: number[];
  rest: number[];
  /** Per-link stiffness 0..1 (1 = rigid). */
  stiff: number[];
}

export function emptyRope(): Rope {
  return { x: [], y: [], ox: [], oy: [], w: [], links: [], rest: [], stiff: [] };
}

/** Appends a straight chain of `n` particles from a to b and links it. Returns the first index. */
export function addChain(
  r: Rope,
  n: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  opts: { segment?: number; bend?: number } = {},
): number {
  'worklet';
  const first = r.x.length;
  const seg = opts.segment ?? Math.hypot(bx - ax, by - ay) / (n - 1);
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1);
    const x = ax + (bx - ax) * u;
    const y = ay + (by - ay) * u;
    r.x.push(x);
    r.y.push(y);
    r.ox.push(x);
    r.oy.push(y);
    r.w.push(1);
  }
  for (let k = 0; k < n - 1; k++) {
    r.links.push(first + k, first + k + 1);
    r.rest.push(seg);
    r.stiff.push(1);
  }
  const bend = opts.bend ?? 0;
  if (bend > 0) {
    for (let k = 0; k < n - 2; k++) {
      r.links.push(first + k, first + k + 2);
      r.rest.push(seg * 2);
      r.stiff.push(bend);
    }
  }
  return first;
}

export function addLink(r: Rope, i: number, j: number, rest: number, stiff = 1): number {
  'worklet';
  r.links.push(i, j);
  r.rest.push(rest);
  r.stiff.push(stiff);
  return r.rest.length - 1;
}

/** Moves a particle to a fixed point and pins it (or unpins with pinned=false). */
export function pin(r: Rope, i: number, x: number, y: number, pinned = true) {
  'worklet';
  r.x[i] = x;
  r.y[i] = y;
  if (pinned) {
    r.ox[i] = x;
    r.oy[i] = y;
  }
  r.w[i] = pinned ? 0 : 1;
}

export interface StepOptions {
  dt: number;
  /** Gravity in scene units / s². */
  gravity?: number;
  /** Fraction of velocity kept per 1/60 s (frame-rate independent). */
  damping?: number;
  iterations?: number;
  /** Optional floor (scene y) particles rest on. */
  floor?: number;
}

/**
 * One simulation step: verlet integration, then constraint relaxation.
 * dt is clamped so a dropped frame can't explode the rope.
 */
export function stepRope(r: Rope, o: StepOptions) {
  'worklet';
  const dt = Math.min(Math.max(o.dt, 0), 1 / 30);
  const g = o.gravity ?? 900;
  const damp = Math.pow(o.damping ?? 0.97, dt * 60);
  const it = o.iterations ?? 8;
  const n = r.x.length;
  const dt2 = dt * dt;
  for (let i = 0; i < n; i++) {
    if (r.w[i] === 0) continue;
    const vx = (r.x[i] - r.ox[i]) * damp;
    const vy = (r.y[i] - r.oy[i]) * damp;
    r.ox[i] = r.x[i];
    r.oy[i] = r.y[i];
    r.x[i] += vx;
    r.y[i] += vy + g * dt2;
  }
  const m = r.rest.length;
  for (let k = 0; k < it; k++) {
    for (let l = 0; l < m; l++) {
      const i = r.links[l * 2];
      const j = r.links[l * 2 + 1];
      const wi = r.w[i];
      const wj = r.w[j];
      const ws = wi + wj;
      if (ws === 0) continue;
      const dx = r.x[j] - r.x[i];
      const dy = r.y[j] - r.y[i];
      const d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
      const diff = ((d - r.rest[l]) / (d * ws)) * r.stiff[l];
      r.x[i] += dx * diff * wi;
      r.y[i] += dy * diff * wi;
      r.x[j] -= dx * diff * wj;
      r.y[j] -= dy * diff * wj;
    }
    if (o.floor !== undefined) {
      for (let i = 0; i < n; i++) {
        if (r.y[i] > o.floor) {
          r.y[i] = o.floor;
          // ground friction
          r.ox[i] = r.x[i] + (r.ox[i] - r.x[i]) * 0.6;
        }
      }
    }
  }
}

/** Current length of the chain first..last (sum of segment lengths). */
export function chainLength(r: Rope, first: number, last: number): number {
  'worklet';
  let L = 0;
  for (let i = first; i < last; i++) L += Math.hypot(r.x[i + 1] - r.x[i], r.y[i + 1] - r.y[i]);
  return L;
}

/** Minimal path-builder shape (Skia's SkPathBuilder satisfies it). */
export interface PathSink {
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  quadTo(x1: number, y1: number, x2: number, y2: number): unknown;
}

/**
 * Appends a smooth curve through particles first..last (quadratic midpoints),
 * so a 10-particle rope reads as a soft curve instead of a polyline.
 */
export function appendChain(p: PathSink, r: Rope, first: number, last: number) {
  'worklet';
  if (last <= first) return;
  p.moveTo(r.x[first], r.y[first]);
  for (let i = first + 1; i < last; i++) {
    p.quadTo(r.x[i], r.y[i], (r.x[i] + r.x[i + 1]) / 2, (r.y[i] + r.y[i + 1]) / 2);
  }
  p.lineTo(r.x[last], r.y[last]);
}
