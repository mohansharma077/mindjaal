/**
 * The constellation-net level map: world-space layout (pure, testable).
 * Each chapter is a region of the net: nine knots on a ring around the
 * chapter's boss knot (level 10, 20, …). The path climbs from Chapter 1 at
 * the bottom to The Net at the top, zig-zagging so each region has room.
 */
export const WORLD = { w: 900, h: 2350 };
export const RING_R = 150;
export const KNOT = 46;

export const CHAPTER_CENTERS: [number, number][] = [
  [450, 2140],
  [630, 1670],
  [270, 1200],
  [630, 730],
  [450, 290],
];

export interface Pt {
  x: number;
  y: number;
}

export function chapterCenter(chapter: number): Pt {
  const [x, y] = CHAPTER_CENTERS[chapter - 1];
  return { x, y };
}

/** World position of a level's knot. */
export function knotPosition(levelId: number): Pt {
  const ch = Math.ceil(levelId / 10);
  const i = (levelId - 1) % 10; // 0..9, 9 = boss
  const c = chapterCenter(ch);
  if (i === 9) return c;
  // start at the bottom-left of the ring, wind clockwise; each chapter rotated a little
  const a = Math.PI * 0.75 + (i / 9) * Math.PI * 2 + ch * 0.35;
  // a gentle irregularity so it reads as a hand-woven net, not a clock face
  const wobble = 1 + 0.08 * Math.sin(levelId * 2.3);
  return { x: c.x + Math.cos(a) * RING_R * wobble, y: c.y + Math.sin(a) * RING_R * wobble };
}

export type Thread = [Pt, Pt];

/** Threads of the net, with the level pair they join (for lighting solved paths). */
export function mapThreads(chapters = 5): { a: number; b: number; kind: 'ring' | 'spoke' | 'bridge' }[] {
  const t: { a: number; b: number; kind: 'ring' | 'spoke' | 'bridge' }[] = [];
  for (let ch = 1; ch <= chapters; ch++) {
    const base = (ch - 1) * 10;
    for (let i = 1; i < 9; i++) t.push({ a: base + i, b: base + i + 1, kind: 'ring' });
    t.push({ a: base + 9, b: base + 1, kind: 'ring' }); // close the ring
    for (let i = 1; i <= 9; i++) t.push({ a: base + i, b: base + 10, kind: 'spoke' });
    if (ch < chapters) t.push({ a: base + 10, b: base + 11, kind: 'bridge' });
  }
  return t;
}

/** Camera clamp: keeps the world on screen (centres it when smaller than the view). */
export function clampCamera(tx: number, ty: number, s: number, vw: number, vh: number, margin = 120): { tx: number; ty: number } {
  'worklet';
  const ww = WORLD.w * s;
  const wh = WORLD.h * s;
  const cx = ww + margin * 2 <= vw ? (vw - ww) / 2 : Math.min(margin, Math.max(vw - ww - margin, tx));
  const cy = wh + margin * 2 <= vh ? (vh - wh) / 2 : Math.min(margin, Math.max(vh - wh - margin, ty));
  return { tx: cx, ty: cy };
}

/** Camera translation that centres a world point at scale s. */
export function centreOn(p: Pt, s: number, vw: number, vh: number): { tx: number; ty: number } {
  'worklet';
  return clampCamera(vw / 2 - p.x * s, vh / 2 - p.y * s, s, vw, vh);
}
