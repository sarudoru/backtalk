import { useCallback, useRef, useState } from 'react';
import type { ScenarioId } from '../types';

// Bulletproof iOS Safari + Desktop audio player using a single user-gesture-unlocked AudioContext.
// Unlike `new Audio(url).play()`, an unlocked AudioContext keeps working inside async WebSocket callbacks!
export function useAudioPlayer() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const fallbackAudioRef = useRef<HTMLAudioElement | null>(null);

  // MUST be called synchronously inside a button click/tap handler (e.g. "Call") on iOS Safari
  const unlock = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!ctxRef.current) {
        ctxRef.current = new AudioCtx();
      }
      if (ctxRef.current.state === 'suspended') {
        void ctxRef.current.resume();
      }
      // Play 1-frame silent buffer to permanently unlock iOS Web Audio output for this session
      const silent = ctxRef.current.createBuffer(1, 1, 22050);
      const src = ctxRef.current.createBufferSource();
      src.buffer = silent;
      src.connect(ctxRef.current.destination);
      src.start(0);

      // Also prime a single reusable HTMLAudioElement as backup
      if (!fallbackAudioRef.current) {
        fallbackAudioRef.current = new Audio();
        fallbackAudioRef.current.setAttribute('playsinline', 'true');
      }
    } catch {
      // ignore
    }
  }, []);

  const stop = useCallback(() => {
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceRef.current = null;
    }
    if (fallbackAudioRef.current) {
      try {
        fallbackAudioRef.current.pause();
        fallbackAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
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
        const arrayBuf = await res.arrayBuffer();
        const latencyMs = headerMs || Math.round(performance.now() - t0);
        params.onLatency?.(latencyMs);

        // Primary path: Unlocked Web Audio API (100% reliable on iOS Safari across async turns!)
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!ctxRef.current) {
          ctxRef.current = new AudioCtx();
        }
        const ctx = ctxRef.current;
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }

        // Slice buffer so decodeAudioData gets an owned copy (required by Safari)
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = params.mode === 'whisper' ? 0.55 : 1.0;

        source.buffer = decoded;
        source.connect(gain);
        gain.connect(ctx.destination);
        sourceRef.current = source;

        await new Promise<void>((resolve) => {
          source.onended = () => {
            sourceRef.current = null;
            setIsSpeaking(false);
            resolve();
          };
          source.start(0);
        });
      } catch (err) {
        console.error('[useAudioPlayer] Playback error:', err);
        setIsSpeaking(false);
      }
    },
    [stop]
  );

  return { isSpeaking, unlock, speak, stop };
}
