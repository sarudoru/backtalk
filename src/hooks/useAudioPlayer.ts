import { useCallback, useRef, useState } from 'react';
import type { ScenarioId } from '../types';

export function useAudioPlayer() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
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

        if (!res.ok) throw new Error('TTS unavailable');

        const headerMs = Number(res.headers.get('X-TTS-Latency-Ms'));
        const blob = await res.blob();
        const latencyMs = headerMs || Math.round(performance.now() - t0);
        params.onLatency?.(latencyMs);

        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        const audio = new Audio(url);
        audio.volume = params.mode === 'whisper' ? 0.55 : 1.0;
        audioRef.current = audio;

        await new Promise<void>((resolve) => {
          audio.onended = () => {
            setIsSpeaking(false);
            resolve();
          };
          audio.onerror = () => {
            setIsSpeaking(false);
            resolve();
          };
          audio.play().catch(() => {
            setIsSpeaking(false);
            resolve();
          });
        });
      } catch {
        // Graceful browser SpeechSynthesis fallback so stage demo never goes silent
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          await new Promise<void>((resolve) => {
            const utter = new SpeechSynthesisUtterance(params.text);
            utter.rate = params.mode === 'whisper' ? 1.15 : 1.05;
            utter.volume = params.mode === 'whisper' ? 0.5 : 1.0;
            utter.onend = () => {
              setIsSpeaking(false);
              resolve();
            };
            utter.onerror = () => {
              setIsSpeaking(false);
              resolve();
            };
            window.speechSynthesis.speak(utter);
          });
        } else {
          setIsSpeaking(false);
        }
      }
    },
    [stop]
  );

  return { isSpeaking, speak, stop };
}
