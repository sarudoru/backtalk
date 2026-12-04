import { useCallback, useRef, useState } from 'react';
import type { ScenarioId } from '../types';

// Tiny 44-byte valid silent WAV data URI used to permanently unlock a single <audio> element on iOS Safari.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

// Single reusable <audio playsinline> element unlocked on user tap.
// Works reliably across async turns on iOS Safari AND routes to loud speaker when mic is paused.
export function useAudioPlayer() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const ensureAudioEl = () => {
    if (!audioRef.current) {
      const el = document.createElement('audio');
      el.setAttribute('playsinline', 'true');
      el.setAttribute('webkit-playsinline', 'true');
      el.preload = 'auto';
      audioRef.current = el;
    }
    return audioRef.current;
  };

  // MUST be called synchronously inside the Call button tap handler!
  const unlock = useCallback(() => {
    try {
      const el = ensureAudioEl();
      el.src = SILENT_WAV_DATA_URI;
      el.volume = 1.0;
      const p = el.play();
      if (p) {
        p.then(() => {
          el.pause();
          el.currentTime = 0;
          setAudioBlocked(false);
        }).catch(() => {});
      }
    } catch {
      // ignore
    }
  }, []);

  const stop = useCallback(() => {
    if (audioRef.current) {
      try {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setIsSpeaking(false);
  }, []);

  const replayLast = useCallback(async () => {
    const el = audioRef.current;
    if (!el || !el.src || el.src === SILENT_WAV_DATA_URI) return;
    setAudioBlocked(false);
    setIsSpeaking(true);
    try {
      el.currentTime = 0;
      await el.play();
    } catch {
      setIsSpeaking(false);
    }
  }, []);

  const speak = useCallback(
    async (params: {
      text: string;
      scenarioId?: ScenarioId;
      mode: 'rep' | 'whisper';
      onLatency?: (ms: number) => void;
    }): Promise<void> => {
      stop();
      setIsSpeaking(true);
      setAudioBlocked(false);

      try {
        const t0 = performance.now();
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: params.text,
            scenarioId: params.scenarioId,
            mode: params.mode,
          }),
        });

        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);

        const headerMs = Number(res.headers.get('X-TTS-Latency-Ms'));
        const blob = await res.blob();
        const latencyMs = headerMs || Math.round(performance.now() - t0);
        params.onLatency?.(latencyMs);

        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        const el = ensureAudioEl();
        el.volume = params.mode === 'whisper' ? 0.55 : 1.0;
        el.src = url;
        el.load();

        await new Promise<void>((resolve) => {
          el.onended = () => {
            setIsSpeaking(false);
            resolve();
          };
          el.onerror = () => {
            setIsSpeaking(false);
            resolve();
          };
          el.play().catch((err) => {
            console.error('[useAudioPlayer] play() blocked:', err);
            setAudioBlocked(true);
            setIsSpeaking(false);
            resolve();
          });
        });
      } catch (err) {
        console.error('[useAudioPlayer] Playback error:', err);
        setIsSpeaking(false);
      }
    },
    [stop]
  );

  return { isSpeaking, audioBlocked, unlock, speak, stop, replayLast };
}
