import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { getAllVocabHints } from './statutes';
import {
  connectLiveTranscribeSession,
  generateLiveCounsel,
  generatePhoneAgentReply,
  hasDeepgramKey,
  hasGeminiKey,
  hasGroqKey,
} from './gemini';
import { fetchSpeechStreamResponse, hasElevenLabsKey } from './elevenlabs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    groq: hasGroqKey(),
    gemini: hasGeminiKey(),
    deepgram: hasDeepgramKey(),
    elevenlabs: hasElevenLabsKey(),
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/counsel', async (req, res) => {
  try {
    const { userContext, transcript, latestUtterance, latestSpeaker, engine } = req.body;
    if (!latestUtterance || typeof latestUtterance !== 'string') {
      return res.status(400).json({ error: 'latestUtterance is required' });
    }
    const counsel = await generateLiveCounsel({
      userContext: typeof userContext === 'string' ? userContext : '',
      transcript: Array.isArray(transcript) ? transcript : [],
      latestUtterance,
      latestSpeaker: latestSpeaker === 'user' ? 'user' : 'rep',
      engine,
    });
    res.json(counsel);
  } catch (err: any) {
    console.error('[/api/counsel] Error:', err);
    res.status(500).json({ error: err?.message || 'Counsel generation failed' });
  }
});

// Independent Phone Simulator endpoint for iPhone (/call)
app.post('/api/phone-sim', async (req, res) => {
  try {
    const { personaPrompt, history, callerSaid } = req.body;
    const result = await generatePhoneAgentReply({
      personaPrompt: personaPrompt || 'You are a San Francisco property manager.',
      history: Array.isArray(history) ? history : [],
      callerSaid: callerSaid || 'Hello?',
    });
    res.json(result);
  } catch (err: any) {
    console.error('[/api/phone-sim] Error:', err);
    res.status(500).json({ error: err?.message || 'Phone agent failed' });
  }
});

// True streaming ElevenLabs v4 Turbo TTS (~200ms TTFB)
app.post('/api/tts', async (req, res) => {
  try {
    const { text, scenarioId, mode } = req.body;
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'text is required' });
    }
    const { response, ttfbMs, modelId } = await fetchSpeechStreamResponse({
      text,
      scenarioId,
      mode: mode === 'whisper' ? 'whisper' : 'rep',
    });
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('X-TTS-Latency-Ms', String(ttfbMs));
    res.setHeader('X-TTS-Model', modelId);

    if (response.body) {
      Readable.fromWeb(response.body as any).pipe(res);
    } else {
      const buf = Buffer.from(await response.arrayBuffer());
      res.send(buf);
    }
  } catch (err: any) {
    console.error('[/api/tts] Error:', err?.message || err);
    res.status(500).json({ error: err?.message || 'TTS failed' });
  }
});

const distPath = path.resolve(__dirname, '../dist');
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/transcribe' });

function dominantSpeakerFromWords(words: any[]): number | null {
  if (!Array.isArray(words) || words.length === 0) return null;
  const counts = new Map<number, number>();
  for (const w of words) {
    if (typeof w?.speaker === 'number') {
      counts.set(w.speaker, (counts.get(w.speaker) || 0) + 1);
    }
  }
  let best: number | null = null;
  let bestCount = -1;
  for (const [spk, cnt] of counts.entries()) {
    if (cnt > bestCount) {
      best = spk;
      bestCount = cnt;
    }
  }
  return best;
}

wss.on('connection', async (ws: WebSocket) => {
  let dgWs: WebSocket | null = null;
  let geminiSession: any = null;
  let lastAudioAt = 0;

  const sendJson = (payload: Record<string, unknown>) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const connectGeminiFallback = async () => {
    if (!hasGeminiKey()) {
      sendJson({ type: 'fallback', message: 'No cloud STT key configured' });
      ws.close();
      return;
    }
    try {
      geminiSession = await connectLiveTranscribeSession({
        onInterim: (text) => sendJson({ type: 'interim', text, speakerId: null, sttMs: 140, engine: 'gemini-live' }),
        onFinal: (text) => sendJson({ type: 'final', text, speakerId: null, sttMs: 180, engine: 'gemini-live' }),
        onError: (err) => sendJson({ type: 'error', message: err }),
        onClose: () => sendJson({ type: 'closed' }),
      });
      sendJson({ type: 'ready', engine: 'gemini-live', diarize: false });
    } catch (err: any) {
      sendJson({ type: 'fallback', message: err?.message || 'Cloud STT unavailable' });
      ws.close();
    }
  };

  if (hasDeepgramKey()) {
    const params = new URLSearchParams({
      model: 'nova-3',
      language: 'en-US',
      encoding: 'linear16',
      sample_rate: '16000',
      channels: '1',
      interim_results: 'true',
      diarize: 'true',
      smart_format: 'true',
      punctuate: 'true',
      endpointing: '400',
      utterance_end_ms: '1000',
    });
    for (const term of getAllVocabHints().slice(0, 18)) {
      params.append('keyterm', term);
    }

    const dgUrl = `wss://api.deepgram.com/v1/listen?${params.toString()}`;
    dgWs = new WebSocket(dgUrl, {
      headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}` },
    });

    let dgOpened = false;
    dgWs.on('open', () => {
      dgOpened = true;
      sendJson({ type: 'ready', engine: 'deepgram-nova-3', diarize: true });
    });

    dgWs.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'Results') {
          const alt = msg.channel?.alternatives?.[0];
          const text = alt?.transcript?.trim();
          if (!text) return;
          const speakerId = dominantSpeakerFromWords(alt?.words || []);
          const sttMs = lastAudioAt ? Math.min(1800, Date.now() - lastAudioAt) : 140;
          sendJson({
            type: msg.is_final ? 'final' : 'interim',
            text,
            speakerId,
            sttMs,
            engine: 'deepgram-nova-3',
          });
        }
      } catch {
        // ignore
      }
    });

    dgWs.on('error', () => {
      if (!dgOpened) {
        dgWs = null;
        void connectGeminiFallback();
      }
    });

    dgWs.on('close', () => {
      if (!dgOpened && !geminiSession) {
        dgWs = null;
        void connectGeminiFallback();
      }
    });
  } else {
    await connectGeminiFallback();
  }

  ws.on('message', (raw, isBinary) => {
    try {
      if (isBinary) {
        const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer);
        lastAudioAt = Date.now();
        if (dgWs && dgWs.readyState === WebSocket.OPEN) {
          dgWs.send(buf);
        } else if (geminiSession) {
          geminiSession.sendRealtimeInput({
            audio: { data: buf.toString('base64'), mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } else {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'end_turn') {
          if (dgWs && dgWs.readyState === WebSocket.OPEN) {
            dgWs.send(JSON.stringify({ type: 'Finalize' }));
          } else if (geminiSession) {
            geminiSession.sendRealtimeInput({ audioStreamEnd: true });
          }
        }
      }
    } catch {
      // ignore
    }
  });

  ws.on('close', () => {
    try {
      if (dgWs && dgWs.readyState === WebSocket.OPEN) {
        dgWs.send(JSON.stringify({ type: 'CloseStream' }));
        dgWs.close();
      }
      geminiSession?.close?.();
    } catch {
      // ignore
    }
    dgWs = null;
    geminiSession = null;
  });
});

const PORT = Number(process.env.PORT || 3001);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n⚡ Backtalk live on http://0.0.0.0:${PORT}`);
  console.log(`   Main App (Mac):        http://localhost:${PORT}/`);
  console.log(`   Phone Caller (iPhone): http://localhost:${PORT}/call\n`);
});
