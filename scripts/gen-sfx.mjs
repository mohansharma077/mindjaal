// Synthesises every MindJaal sound effect from scratch (no samples), so all
// audio is original and released under CC0. Run: node scripts/gen-sfx.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RATE = 22050;
const OUT = join(process.cwd(), 'assets', 'sfx');
mkdirSync(OUT, { recursive: true });

// Deterministic noise so regenerating gives identical files.
let seed = 1234567;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const noise = () => rnd() * 2 - 1;

function wav(name, samples) {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = peak > 0 ? 0.85 / peak : 1;
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * gain)) * 32767), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(join(OUT, `${name}.wav`), Buffer.concat([h, data]));
  console.log(`${name}.wav  ${(samples.length / RATE).toFixed(2)}s`);
}

const buf = (sec) => new Float32Array(Math.floor(sec * RATE));
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));

// Thread pluck: Karplus-Strong string.
function pluck(freq, sec, bright = 0.5) {
  const out = buf(sec);
  const n = Math.round(RATE / freq);
  const ring = Array.from({ length: n }, () => noise());
  let idx = 0;
  for (let i = 0; i < out.length; i++) {
    const a = ring[idx];
    const b = ring[(idx + 1) % n];
    ring[idx] = (a * (1 - bright) + b * bright) * 0.996;
    out[i] = a;
    idx = (idx + 1) % n;
  }
  return out;
}

function bell(out, start, freq, amp, decay) {
  const s0 = Math.floor(start * RATE);
  for (let i = s0; i < out.length; i++) {
    const t = (i - s0) / RATE;
    const e = env(t, 0.004, decay);
    out[i] += amp * e * (Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(2 * Math.PI * freq * 2.01 * t) * Math.exp(-t * 3) + 0.15 * Math.sin(2 * Math.PI * freq * 2.76 * t) * Math.exp(-t * 6));
  }
}

// pluck
wav('pluck', pluck(392, 0.7, 0.5));

// thud: soft low knock
{
  const o = buf(0.3);
  let lp = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const f = 90 * Math.exp(-t * 6) + 45;
    lp += 0.08 * (noise() - lp);
    o[i] = env(t, 0.003, 0.07) * (Math.sin(2 * Math.PI * f * t) + 0.3 * lp);
  }
  wav('thud', o);
}

// chime: rising arpeggio (D major pentatonic, santoor-ish)
{
  const o = buf(1.8);
  [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, k) => bell(o, k * 0.085, f, 1 - k * 0.08, 0.55));
  wav('chime', o);
}

// whoosh: swelling filtered noise
{
  const o = buf(0.45);
  let lp = 0;
  let bp = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const cut = 0.02 + 0.2 * Math.sin((Math.PI * t) / 0.45);
    lp += cut * (noise() - lp);
    bp += 0.5 * (lp - bp);
    o[i] = Math.sin((Math.PI * t) / 0.45) ** 2 * (lp - bp * 0.5);
  }
  wav('whoosh', o);
}

// pop: balloon burst
{
  const o = buf(0.25);
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    o[i] = env(t, 0.001, 0.03) * noise() + 0.6 * env(t, 0.001, 0.05) * Math.sin(2 * Math.PI * 110 * t);
  }
  wav('pop', o);
}

// spark: flint crackle
{
  const o = buf(0.18);
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const crackle = rnd() < 0.04 ? noise() * 2 : noise() * 0.2;
    o[i] = env(t, 0.001, 0.04) * crackle + 0.3 * env(t, 0.001, 0.02) * Math.sin(2 * Math.PI * 2400 * t);
  }
  wav('spark', o);
}

// hum: taut thread resonance
{
  const o = buf(0.6);
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    const e = Math.sin((Math.PI * t) / 0.6);
    o[i] = e * (Math.sin(2 * Math.PI * 220 * t) + 0.5 * Math.sin(2 * Math.PI * 330 * t) + 0.2 * Math.sin(2 * Math.PI * 440 * t + Math.sin(t * 30)));
  }
  wav('hum', o);
}

// hoot: owl "hoo-hoo"
{
  const o = buf(0.9);
  const note = (start, len, f) => {
    for (let i = Math.floor(start * RATE); i < Math.min(o.length, (start + len) * RATE); i++) {
      const t = i / RATE - start;
      const e = Math.sin((Math.PI * t) / len) ** 1.5;
      const ff = f * (1 - 0.06 * (t / len)) + 4 * Math.sin(t * 34);
      o[i] += e * (Math.sin(2 * Math.PI * ff * t) + 0.08 * noise());
    }
  };
  note(0.0, 0.28, 420);
  note(0.38, 0.45, 400);
  wav('hoot', o);
}

// splash: water
{
  const o = buf(0.6);
  let lp = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    lp += (0.3 * Math.exp(-t * 4) + 0.03) * (noise() - lp);
    o[i] = env(t, 0.01, 0.18) * lp + 0.2 * env(t, 0.005, 0.05) * Math.sin(2 * Math.PI * (300 + 600 * Math.exp(-t * 20)) * t);
  }
  wav('splash', o);
}

// tick: tiny UI tap
{
  const o = buf(0.05);
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    o[i] = env(t, 0.0005, 0.008) * Math.sin(2 * Math.PI * 1800 * t);
  }
  wav('tick', o);
}

// rumble: rock rolling
{
  const o = buf(0.8);
  let lp = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / RATE;
    lp += 0.03 * (noise() - lp);
    o[i] = Math.sin((Math.PI * t) / 0.8) * (lp * 3 + 0.4 * Math.sin(2 * Math.PI * 55 * t) * (0.5 + 0.5 * Math.sin(t * 40)));
  }
  wav('rumble', o);
}
