import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { getSettings } from '../state/store';

const SOURCES = {
  pluck: require('../../assets/sfx/pluck.wav'),
  thud: require('../../assets/sfx/thud.wav'),
  chime: require('../../assets/sfx/chime.wav'),
  whoosh: require('../../assets/sfx/whoosh.wav'),
  pop: require('../../assets/sfx/pop.wav'),
  spark: require('../../assets/sfx/spark.wav'),
  hum: require('../../assets/sfx/hum.wav'),
  hoot: require('../../assets/sfx/hoot.wav'),
  splash: require('../../assets/sfx/splash.wav'),
  tick: require('../../assets/sfx/tick.wav'),
  rumble: require('../../assets/sfx/rumble.wav'),
  wrong: require('../../assets/sfx/wrong.wav'),
  star1: require('../../assets/sfx/star1.wav'),
  star2: require('../../assets/sfx/star2.wav'),
  star3: require('../../assets/sfx/star3.wav'),
  coin: require('../../assets/sfx/coin.wav'),
  ding: require('../../assets/sfx/ding.wav'),
} as const;

export type Sfx = keyof typeof SOURCES;

/** Voices per sound, so rapid repeats (plucks, sparks) can overlap. */
const VOICES = 3;
const pools = new Map<Sfx, { players: AudioPlayer[]; next: number }>();
let ready = false;

export async function initAudio(): Promise<void> {
  if (ready) return;
  ready = true;
  try {
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
  } catch {
    // Not fatal: some platforms (web) ignore audio modes.
  }
}

function pool(name: Sfx) {
  let p = pools.get(name);
  if (!p) {
    p = { players: [], next: 0 };
    pools.set(name, p);
  }
  if (p.players.length < VOICES) {
    try {
      const player = createAudioPlayer(SOURCES[name]);
      player.shouldCorrectPitch = false; // a faster rate should also play higher, like a tape
      p.players.push(player);
    } catch {
      // Audio unavailable: stay silent rather than crash a level.
    }
  }
  return p;
}

/**
 * Plays a sound effect. Respects the sound setting and the in-game mute,
 * unless `force` is set (used by levels that deliberately override mute).
 */
export function playSfx(name: Sfx, opts: { volume?: number; rate?: number; force?: boolean } = {}): void {
  const s = getSettings();
  if (!opts.force && (!s.sound || s.muted)) return;
  const p = pool(name);
  if (p.players.length === 0) return;
  const player = p.players[p.next % p.players.length];
  p.next++;
  try {
    player.volume = opts.volume ?? 1;
    // Always set the rate: players are pooled, so a sped-up play must not leak into the next one.
    const rate = opts.rate ?? 1;
    if (player.playbackRate !== rate) player.setPlaybackRate(rate);
    player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // ignore
  }
}

/** Warm up the most common sounds so the first tap has no latency. */
export function preloadSfx(): void {
  (['pluck', 'wrong', 'chime', 'ding', 'tick', 'star1', 'star2', 'star3', 'coin'] as Sfx[]).forEach((n) => pool(n));
}
