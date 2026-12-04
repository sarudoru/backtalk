import { useCallback, useEffect, useRef, useState } from 'react';

interface UseLiveAudioOptions {
  onInterim: (text: string, sttMs: number, speakerId: number | null) => void;
  onFinal: (text: string, sttMs: number, speakerId: number | null) => void;
  onEngineChange?: (engine: 'deepgram-nova-3' | 'gemini-live' | 'web-speech', diarize: boolean) => void;
}

export function useLiveAudio({ onInterim, onFinal, onEngineChange }: UseLiveAudioOptions) {
  const [isListening, setIsListening] = useState(false);
  const [rmsLevel, setRmsLevel] = useState(0);
  const [engine, setEngine] = useState<'deepgram-nova-3' | 'gemini-live' | 'web-speech'>('deepgram-nova-3');
  const [diarizeActive, setDiarizeActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletRef = useRef<AudioWorkletNode | null>(null);
  const speechRecRef = useRef<any>(null);

  const onInterimRef = useRef(onInterim);
  const onFinalRef = useRef(onFinal);
  onInterimRef.current = onInterim;
  onFinalRef.current = onFinal;

  // Client-side Hybrid VAD state
  const speakingRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);
  const isListeningRef = useRef(false);

  const stop = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);
    setRmsLevel(0);

    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    if (speechRecRef.current) {
      try {
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }

    if (workletRef.current) {
      try {
        workletRef.current.disconnect();
      } catch {
        // ignore
      }
      workletRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
  }, []);

  const startWebSpeechFallback = useCallback(() => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicError('Live STT unavailable in this browser. Use quick-reply or type below.');
      stop();
      return;
    }

    setEngine('web-speech');
    setDiarizeActive(false);
    onEngineChange?.('web-speech', false);

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript?.trim();
        if (!txt) continue;
        if (res.isFinal) {
          onFinalRef.current(txt, 160, null);
        } else {
          interim += (interim ? ' ' : '') + txt;
        }
      }
      if (interim) {
        onInterimRef.current(interim, 110, null);
      }
    };

    rec.onerror = (e: any) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setMicError(`Mic STT: ${e.error}`);
      }
    };

    rec.onend = () => {
      if (isListeningRef.current) {
        try {
          rec.start();
        } catch {
          // ignore
        }
      }
    };

    speechRecRef.current = rec;
    try {
      rec.start();
    } catch (err: any) {
      setMicError(err?.message || 'Could not start speech recognition');
    }
  }, [onEngineChange, stop]);

  const start = useCallback(async () => {
    setMicError(null);
    stop();

    isListeningRef.current = true;
    setIsListening(true);

    // Try Gemini 3.5 Transcribe Live over WebSocket first for lowest latency + legal vocab biasing
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/transcribe`;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      let wsReady = false;
      let fellBack = false;

      const triggerFallback = () => {
        if (fellBack || !isListeningRef.current) return;
        fellBack = true;
        try {
          ws.close();
        } catch {
          // ignore
        }
        startWebSpeechFallback();
      };

      const readyTimeout = window.setTimeout(() => {
        if (!wsReady) triggerFallback();
      }, 3500);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            wsReady = true;
            window.clearTimeout(readyTimeout);
            const eng = msg.engine === 'deepgram-nova-3' ? 'deepgram-nova-3' : 'gemini-live';
            const diar = Boolean(msg.diarize);
            setEngine(eng);
            setDiarizeActive(diar);
            onEngineChange?.(eng, diar);
          } else if (msg.type === 'interim' && msg.text) {
            onInterimRef.current(msg.text, msg.sttMs || 140, typeof msg.speakerId === 'number' ? msg.speakerId : null);
          } else if (msg.type === 'final' && msg.text) {
            onFinalRef.current(msg.text, msg.sttMs || 180, typeof msg.speakerId === 'number' ? msg.speakerId : null);
          } else if (msg.type === 'fallback' || msg.type === 'error') {
            window.clearTimeout(readyTimeout);
            triggerFallback();
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        window.clearTimeout(readyTimeout);
        triggerFallback();
      };

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      await ctx.audioWorklet.addModule('/pcm-processor.js');
      const source = ctx.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(ctx, 'pcm-processor');
      workletRef.current = worklet;

      worklet.port.onmessage = (ev) => {
        const { buffer, rms } = ev.data;
        setRmsLevel(Math.min(1, rms * 6));

        // Hybrid client-side VAD: flush audioStreamEnd after 550ms silence for sub-second finality
        if (rms > 0.022) {
          speakingRef.current = true;
          if (silenceTimerRef.current) {
            window.clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
        } else if (speakingRef.current && !silenceTimerRef.current) {
          silenceTimerRef.current = window.setTimeout(() => {
            speakingRef.current = false;
            silenceTimerRef.current = null;
            if (wsRef.current?.readyState === WebSocket.OPEN && wsReady) {
              wsRef.current.send(JSON.stringify({ type: 'end_turn' }));
            }
          }, 550);
        }

        if (wsRef.current?.readyState === WebSocket.OPEN && wsReady) {
          wsRef.current.send(buffer);
        }
      };

      source.connect(worklet);
    } catch (err: any) {
      setMicError(err?.message || 'Microphone permission denied');
      stop();
    }
  }, [onEngineChange, startWebSpeechFallback, stop]);

  useEffect(() => {
    return () => stop();
  }, [stop]);

  return {
    isListening,
    rmsLevel,
    engine,
    diarizeActive,
    micError,
    start,
    stop,
  };
}
