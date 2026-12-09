import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { deviceEvents } from '../engine/events';
import { BlowDetector } from '../game/detectors';

export type MicPermission = 'unknown' | 'undetermined' | 'granted' | 'denied';

/**
 * Microphone for the blow puzzle. Audio arrives as live PCM buffers and only
 * a loudness number is kept: nothing is recorded, stored or uploaded.
 * Permission is asked in context, by the level, after a friendly explanation.
 */
export function useMicBlow(enabled: boolean) {
  const [permission, setPermission] = useState<MicPermission>('unknown');
  const [canAskAgain, setCanAskAgain] = useState(true);
  const detector = useRef(new BlowDetector());

  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'float32',
    onBuffer: (b) => {
      const samples = new Float32Array(b.data);
      if (samples.length === 0) return;
      let sum = 0;
      for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
      const level = rmsToLevel(Math.sqrt(sum / samples.length));
      const hit = detector.current.push(level, b.timestamp);
      if (hit !== null) deviceEvents.emit('micBlow', { amplitude: hit });
    },
  });

  useEffect(() => {
    let alive = true;
    getRecordingPermissionsAsync()
      .then((p) => {
        if (!alive) return;
        setPermission(p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied');
        setCanAskAgain(p.canAskAgain);
      })
      .catch(() => alive && setPermission('denied'));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled || permission !== 'granted') return;
    let started = false;
    setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      .then(() => stream.start())
      .then(() => {
        started = true;
      })
      .catch(() => {});
    return () => {
      try {
        if (started || stream.isStreaming) stream.stop();
      } catch {
        // already stopped
      }
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    };
  }, [enabled, permission, stream]);

  const request = useCallback(async () => {
    try {
      const p = await requestRecordingPermissionsAsync();
      setPermission(p.granted ? 'granted' : 'denied');
      setCanAskAgain(p.canAskAgain);
      return p.granted;
    } catch {
      setPermission('denied');
      return false;
    }
  }, []);

  return { permission, canAskAgain, request };
}

/** RMS of float samples (−1..1) → 0..1 on a 60 dB scale. */
export function rmsToLevel(rms: number): number {
  if (rms <= 0) return 0;
  const db = 20 * Math.log10(rms);
  return Math.max(0, Math.min(1, (db + 60) / 60));
}
