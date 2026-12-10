// Synthesises every MindJaal sound effect from scratch (no samples), so all
// audio is original and released under CC0. Run: node scripts/gen-sfx.mjs
//
// Each sound is mixed to its own loudness (a UI tick sits well below the solve
// chime), faded at both ends so nothing clicks, and given a touch of room
// reverb where it helps, so the set sounds like it belongs to one world.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RATE = 44100;
const OUT = join(process.cwd(), 'assets', 'sfx');
mkdirSync(OUT, { recursive: true });

// Deterministic noise so regenerating gives identical files.
let seed = 1234567;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const noise = () => rnd() * 2 - 1;
const TAU = 2 * Math.PI;

const buf = (sec) => new Float32Array(Math.floor(sec * RATE));
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));

/** Small Schroeder room: four combs into two all-passes, mixed in at `wet`. */
function reverb(x, wet = 0.2, size = 1, tail = 0.6) {
  const out = new Float32Array(x.length + Math.floor(tail * RATE));
  out.set(x);
  const dry = Float32Array.from(out);
  const combs = [1116, 1188, 1277, 1356].map((d) => Math.floor(d * size * (RATE / 44100)));
  const wetSig = new Float32Array(out.length);
  for (const d of combs) {
    const line = new Float32Array(d);
    let i = 0;
    let lp = 0;
    for (let n = 0; n < out.length; n++) {
      const y = line[i];
      lp = y * 0.7 + lp * 0.3; // damping: darker tail
      line[i] = dry[n] + lp * 0.8;
      wetSig[n] += y / combs.length;
      i = (i + 1) % d;
    }
  }
  for (const d of [556, 441]) {
    const line = new Float32Array(d);
    let i = 0;
    for (let n = 0; n < out.length; n++) {
      const b = line[i];
      const v = wetSig[n] + b * 0.5;
      line[i] = v;
      wetSig[n] = b - v * 0.5;
      i = (i + 1) % d;
    }
  }
  for (let n = 0; n < out.length; n++) out[n] = dry[n] + wetSig[n] * wet;
  return out;
}

/** Removes DC, fades the ends, scales to `peak` and writes a 16-bit mono WAV. */
function wav(name, samples, peak = 0.8) {
  // gentle high-pass (DC blocker)
  let px = 0;
  let py = 0;
  for (let i = 0; i < samples.length; i++) {
    const y = samples[i] - px + 0.995 * py;
    px = samples[i];
    py = y;
    samples[i] = y;
  }
  // trim trailing silence
  let end = samples.length;
  while (end > 1 && Math.abs(samples[end - 1]) < 1e-4) end--;
  samples = samples.subarray(0, end);
  const fin = Math.min(samples.length, Math.floor(0.002 * RATE));
  const fout = Math.min(samples.length, Math.floor(0.03 * RATE));
  for (let i = 0; i < fin; i++) samples[i] *= i / fin;
  for (let i = 0; i < fout; i++) samples[samples.length - 1 - i] *= i / fout;

  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  const gain = max > 0 ? peak / max : 1;
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.tanh(s * gain * 1.1) / Math.tanh(1.1) * 32767 * 0.999), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(join(OUT, `${name}.wav`), Buffer.concat([h, data]));
  console.log(`${name.padEnd(7)} ${(samples.length / RATE).toFixed(2)}s  peak ${peak}`);
}

/** Karplus-Strong string with a pick-position comb and a warm body resonance. */
function pluck(freq, sec, bright = 0.5, decay = 0.998) {
  const out = buf(sec);
  const n = Math.round(RATE / freq);
  const ring = Array.from({ length: n }, () => noise());
  // pick near the end of the string: soften the excitation
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) ring[i] = (ring[i] + ring[(i + 1) % n]) / 2;
  let idx = 0;
  let body = 0;
  let bodyV = 0;
  const bw = TAU * 180 / RATE;
  for (let i = 0; i < out.length; i++) {
    const a = ring[idx];
    const b = ring[(idx + 1) % n];
    ring[idx] = (a * (1 - bright) + b * bright) * decay;
    // resonant body (damped oscillator driven by the string)
    bodyV += (a - body) * bw * bw - bodyV * 0.02;
    body += bodyV;
    out[i] = a + body * 0.15;
    idx = (idx + 1) % n;
  }
  return out;
}

/** Bell / glass partials; `glass` raises the inharmonic shimmer. */
function bell(out, start, freq, amp, decay, glass = 0.35) {
  const s0 = Math.floor(start * RATE);
  for (let i = s0; i < out.length; i++) {
    const t = (i - s0) / RATE;
    const e = env(t, 0.003, decay);
    if (e < 1e-4 && t > 0.05) break;
    out[i] += amp * e * (
      Math.sin(TAU * freq * t) +
      glass * Math.sin(TAU * freq * 2.0 * t) * Math.exp(-t * 4) +
      glass * 0.5 * Math.sin(TAU * freq * 2.76 * t) * Math.exp(-t * 7) +
      0.12 * Math.sin(TAU * freq * 5.4 * t) * Math.exp(-t * 18)
    );
  }
}

/** A short pitched sine "blip" with a glide from f0 to f1. */
function blip(out, start, len, f0, f1, amp) {
  const s0 = Math.floor(start * RATE);
  let ph = 0;
  for (let i = s0; i < Math.min(out.length, s0 + len * RATE); i++) {
    const t = (i - s0) / RATE;
    const k = t / len;
    const f = f0 * Math.pow(f1 / f0, k);
    ph += TAU * f / RATE;
    const e = Math.sin(Math.PI * Math.min(1, k * 1.02)) ** 0.8;
    out[i] += amp * e * (Math.sin(ph) + 0.25 * Math.sin(2 * ph));
  }
}

// ── thread sounds ────────────────────────────────────────────────────────────

// pluck: a warm silk string (G4), the game's signature tap
wav('pluck', reverb(pluck(392, 0.9, 0.48), 0.18, 0.9, 0.5), 0.7);

// hum: a taut thread, slow shimmer between two close partials
{
  const o = buf(0.7);
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const e = Math.sin((Math.PI * t) / 0.7) ** 1.5;
    o[i] = e * (Math.sin(TAU * 220 * t) + 0.5 * Math.sin(TAU * 221.8 * t) + 0.35 * Math.sin(TAU * 330 * t) + 0.12 * Math.sin(TAU * 440 * t + Math.sin(t * 30)));
  }
  wav('hum', reverb(o, 0.15), 0.4);
}

// ── feedback ─────────────────────────────────────────────────────────────────

// wrong: a playful "bloop-bloop" falling two-step, cheeky rather than harsh
{
  const o = buf(0.45);
  blip(o, 0.0, 0.12, 520, 400, 1);
  blip(o, 0.13, 0.2, 380, 230, 1);
  wav('wrong', reverb(o, 0.12, 0.7, 0.3), 0.42);
}

// chime: the solve, a rising glassy arpeggio over a soft pad, with a long room tail
{
  const o = buf(2.2);
  const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98, 1760.0];
  notes.forEach((f, k) => bell(o, k * 0.075, f, 1 - k * 0.07, 0.5 + k * 0.06, 0.4));
  // warm pad underneath: D major, swelling in and out
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const e = Math.min(1, t / 0.25) * Math.exp(-Math.max(0, t - 0.4) / 0.6);
    o[i] += 0.12 * e * (Math.sin(TAU * 293.66 * t) + Math.sin(TAU * 369.99 * t) + 0.8 * Math.sin(TAU * 440 * t));
  }
  wav('chime', reverb(o, 0.35, 1.1, 1.2), 0.85);
}

// ding: a level's own "that worked" moment. One soft, round bell note (A5)
// with a short tail, so it sits under the solve chime instead of competing.
{
  const o = buf(0.8);
  bell(o, 0, 880, 1, 0.22, 0.2);
  bell(o, 0, 1318.51, 0.3, 0.12, 0.1); // a fifth above, faint
  wav('ding', reverb(o, 0.15, 0.8, 0.3), 0.45);
}

// star1-3: the stars stamping onto the Solved card, each a step up (A5, C#6, E6)
[880, 1108.73, 1318.51].forEach((f, k) => {
  const o = buf(0.9);
  bell(o, 0, f, 1, 0.28, 0.5);
  bell(o, 0, f * 2, 0.25, 0.12, 0.2); // sparkle on top
  // soft "stamp" thump under the ping
  for (let i = 0; i < 0.06 * RATE; i++) {
    const t = i / RATE;
    o[i] += 0.5 * env(t, 0.001, 0.015) * Math.sin(TAU * (160 - 600 * t) * t);
  }
  wav(`star${k + 1}`, reverb(o, 0.25, 1, 0.6), 0.6 + k * 0.05);
});

// coin: a tiny bright ping for each Thread counted up
{
  const o = buf(0.25);
  bell(o, 0, 1975.5, 1, 0.06, 0.3);
  bell(o, 0.035, 2637, 0.7, 0.08, 0.3);
  wav('coin', reverb(o, 0.15, 0.6, 0.25), 0.4);
}

// ── UI ───────────────────────────────────────────────────────────────────────

// tick: a soft wooden tap for buttons (quiet, never shrill)
{
  const o = buf(0.06);
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    o[i] = env(t, 0.0004, 0.006) * (Math.sin(TAU * 1250 * t) + 0.6 * Math.sin(TAU * 2310 * t)) + 0.3 * env(t, 0.0002, 0.0015) * noise();
  }
  wav('tick', o, 0.35);
}

// ── world sounds used by levels ──────────────────────────────────────────────

// thud: a soft wooden knock (rocks, apples, landings)
{
  const o = buf(0.35);
  let lp = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const f = 110 * Math.exp(-t * 18) + 58;
    lp += 0.06 * (noise() - lp);
    o[i] = env(t, 0.002, 0.08) * (Math.sin(TAU * f * t) + 0.5 * lp * Math.exp(-t * 30)) + 0.25 * env(t, 0.001, 0.02) * Math.sin(TAU * 420 * t);
  }
  wav('thud', reverb(o, 0.08, 0.6, 0.2), 0.75);
}

// whoosh: air past a swinging thread
{
  const len = 0.5;
  const o = buf(len);
  let lp = 0;
  let lp2 = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const sw = Math.sin((Math.PI * t) / len);
    const cut = 0.01 + 0.12 * sw * sw;
    lp += cut * (noise() - lp);
    lp2 += cut * (lp - lp2);
    o[i] = sw ** 2 * (lp - lp2 * 0.6);
  }
  wav('whoosh', reverb(o, 0.12, 0.8, 0.25), 0.55);
}

// pop: a balloon burst, crisp snap plus a low "thoop"
{
  const o = buf(0.3);
  let hp = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const n = noise();
    const h = n - hp;
    hp = n;
    o[i] = env(t, 0.0005, 0.012) * h * 1.4 + 0.7 * env(t, 0.001, 0.05) * Math.sin(TAU * (180 * Math.exp(-t * 25) + 70) * t);
  }
  wav('pop', reverb(o, 0.15, 0.9, 0.35), 0.8);
}

// spark: a crackle of light (fuses, the solve burst)
{
  const o = buf(0.35);
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const crackle = rnd() < 0.012 * Math.exp(-t * 6) * 4 ? noise() * 2.5 : noise() * 0.08;
    o[i] = env(t, 0.001, 0.08) * crackle;
  }
  bell(o, 0, 3520, 0.25, 0.05, 0.2);
  wav('spark', reverb(o, 0.2, 0.8, 0.3), 0.55);
}

// hoot: an owl's soft "hoo-hoo", breathy
{
  const o = buf(1.0);
  const note = (start, len, f) => {
    let ph = 0;
    let lp = 0;
    for (let i = Math.floor(start * RATE); i < Math.min(o.length, (start + len) * RATE); i++) {
      const t = i / RATE - start;
      const e = Math.sin((Math.PI * t) / len) ** 1.5;
      const ff = f * (1 - 0.07 * (t / len)) + 3 * Math.sin(t * 30);
      ph += TAU * ff / RATE;
      lp += 0.1 * (noise() - lp);
      o[i] += e * (Math.sin(ph) + 0.2 * Math.sin(2 * ph) + 0.25 * lp);
    }
  };
  note(0.0, 0.26, 410);
  note(0.36, 0.48, 390);
  wav('hoot', reverb(o, 0.3, 1.2, 0.6), 0.6);
}

// splash: water, a bright plip then a fizzy settle
{
  const o = buf(0.7);
  let lp = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    lp += (0.35 * Math.exp(-t * 5) + 0.03) * (noise() - lp);
    o[i] = env(t, 0.01, 0.2) * lp;
  }
  blip(o, 0.0, 0.07, 500, 1400, 0.5);
  blip(o, 0.09, 0.05, 700, 1700, 0.25);
  wav('splash', reverb(o, 0.2, 1, 0.4), 0.65);
}

// rumble: a heavy rock rolling
{
  const o = buf(0.9);
  let lp = 0;
  let lp2 = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    lp += 0.02 * (noise() - lp);
    lp2 += 0.02 * (lp - lp2);
    const bumps = 0.6 + 0.4 * Math.sin(t * 38) * Math.sin(t * 11);
    o[i] = Math.sin((Math.PI * t) / 0.9) * bumps * (lp2 * 6 + 0.35 * Math.sin(TAU * 52 * t));
  }
  wav('rumble', reverb(o, 0.1, 1, 0.3), 0.8);
}
