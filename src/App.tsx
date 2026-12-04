import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUp,
  Copy,
  Check,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useLiveAudio } from './hooks/useLiveAudio';
import { PhoneSimPage } from './pages/PhoneSimPage';
import type { SpeakerRole, TranscriptTurn } from './types';

interface ActiveAdvice {
  tacticTitle: string;
  whatTheyAreDoing: string;
  whatToSay: string;
  lawReference: string | null;
  latencyMs: number;
  engineLabel: string;
}

const QUICK_FILLS = [
  {
    label: 'Deposit withheld',
    text: 'I moved out of my San Francisco apartment 28 days ago. My landlord withheld $2,600 of my $3,200 security deposit for painting and cleaning without sending itemized receipts.',
  },
  {
    label: 'Insurance denial',
    text: 'My health insurer denied a doctor-ordered $4,800 spine MRI as not medically necessary under internal guidelines.',
  },
  {
    label: 'Cancelled flight',
    text: 'My $940 domestic flight was cancelled and rebooked 7 hours later. The airline is refusing a cash refund and pushing a travel voucher.',
  },
];

function nowClock(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
}

const WAVE_WEIGHTS = [0.35, 0.72, 1.0, 0.6, 0.9, 0.5, 0.78, 0.4];

export default function App() {
  // Route /call directly to the standalone iPhone caller simulator
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/call')) {
    return <PhoneSimPage />;
  }

  const [userContext, setUserContext] = useState('');
  const [inSession, setInSession] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [interimText, setInterimText] = useState('');
  const [advice, setAdvice] = useState<ActiveAdvice | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const [repSpeakerId, setRepSpeakerId] = useState<number>(0);
  const [activeSpeakerTag, setActiveSpeakerTag] = useState<'rep' | 'user'>('rep');
  const [engineChoice, setEngineChoice] = useState<string>('auto');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [sttEngine, setSttEngine] = useState<'deepgram-nova-3' | 'gemini-live' | 'web-speech'>('deepgram-nova-3');

  const transcriptRef = useRef(transcript);
  transcriptRef.current = transcript;
  const userContextRef = useRef(userContext);
  userContextRef.current = userContext;
  const repSpeakerIdRef = useRef(repSpeakerId);
  repSpeakerIdRef.current = repSpeakerId;
  const activeSpeakerRef = useRef(activeSpeakerTag);
  activeSpeakerRef.current = activeSpeakerTag;
  const engineChoiceRef = useRef(engineChoice);
  engineChoiceRef.current = engineChoice;
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [transcript, interimText]);

  const evaluateUtterance = useCallback(async (utterance: string, speaker: 'rep' | 'user', history: TranscriptTurn[]) => {
    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/counsel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userContext: userContextRef.current,
          transcript: history,
          latestUtterance: utterance,
          latestSpeaker: speaker,
          engine: engineChoiceRef.current,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.latencyMs && data.engineLabel !== 'GATE') {
        setLastLatencyMs(data.latencyMs);
      }
      // Only update the two views when there's an actual claim/argument — stay calm on greetings!
      if (data.shouldUpdate && data.whatToSay) {
        setAdvice({
          tacticTitle: data.tacticTitle || 'Key point',
          whatTheyAreDoing: data.whatTheyAreDoing || '',
          whatToSay: data.whatToSay,
          lawReference: data.lawReference || null,
          latencyMs: data.latencyMs,
          engineLabel: data.engineLabel,
        });
      }
    } catch (err) {
      console.error('Counsel error:', err);
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

  const handleFinalSpeech = useCallback(
    (text: string, forcedSpeaker?: SpeakerRole) => {
      const clean = text.trim();
      if (!clean) return;
      const speaker: 'rep' | 'user' =
        forcedSpeaker === 'rep' || forcedSpeaker === 'user' ? forcedSpeaker : activeSpeakerRef.current;

      const turn: TranscriptTurn = {
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        speaker,
        text: clean,
        timestamp: nowClock(),
        isFinal: true,
      };
      const next = [...transcriptRef.current, turn];
      setTranscript(next);
      setInterimText('');
      void evaluateUtterance(clean, speaker, next);
    },
    [evaluateUtterance]
  );

  const liveAudio = useLiveAudio({
    onInterim: (txt, _ms, speakerId) => {
      if (speakerId !== null) {
        setActiveSpeakerTag(speakerId === repSpeakerIdRef.current ? 'rep' : 'user');
      }
      setInterimText(txt);
    },
    onFinal: (txt, _ms, speakerId) => {
      const role: SpeakerRole | undefined =
        speakerId !== null ? (speakerId === repSpeakerIdRef.current ? 'rep' : 'user') : undefined;
      handleFinalSpeech(txt, role);
    },
    onEngineChange: (eng) => setSttEngine(eng),
  });

  const handleStart = async () => {
    setInSession(true);
    await liveAudio.start();
  };

  const handleReset = () => {
    liveAudio.stop();
    setInSession(false);
    setTranscript([]);
    setInterimText('');
    setAdvice(null);
    setLastLatencyMs(null);
  };

  const handleSwapSpeakers = () => {
    setRepSpeakerId((prev) => (prev === 0 ? 1 : 0));
    setTranscript((prev) =>
      prev.map((t) => ({ ...t, speaker: t.speaker === 'rep' ? 'user' : 'rep' }))
    );
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const text = draft.trim();
    setDraft('');
    handleFinalSpeech(text, activeSpeakerTag);
  };

  const handleCopySay = () => {
    if (!advice?.whatToSay) return;
    navigator.clipboard.writeText(advice.whatToSay).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1300);
  };

  return (
    <>
      <div className="ambient-canvas" aria-hidden="true">
        <div className="glow-orb glow-orb-1" />
        <div className="glow-orb glow-orb-2" />
        <div className="glow-orb glow-orb-3" />
      </div>

      <div className="app-shell">
        {/* Whisper-Minimal Top Bar */}
        <header className="top-nav">
          <div className="brand-lockup">
            <div className="brand-orb">
              <Sparkles size={14} strokeWidth={2.2} />
            </div>
            <div className="brand-name">Backtalk</div>
          </div>

          <div className="nav-right">
            {inSession && (
              <button className="btn btn-ghost btn-sm" onClick={handleReset} title="Start over">
                <RotateCcw size={14} />
                New call
              </button>
            )}

            <div style={{ position: 'relative' }}>
              <button
                className="status-trigger"
                onClick={() => setInspectorOpen((v) => !v)}
                aria-expanded={inspectorOpen}
              >
                <span className={`live-dot ${liveAudio.isListening ? 'listening' : ''}`} />
                <span>{liveAudio.isListening ? 'Listening' : lastLatencyMs ? `${lastLatencyMs}ms` : 'Ready'}</span>
                <SlidersHorizontal size={12} opacity={0.6} />
              </button>

              {inspectorOpen && (
                <div className="inspector-popover">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, fontWeight: 600 }}>
                    <span>Live Pipeline</span>
                    <button className="btn btn-ghost btn-sm" style={{ padding: 4 }} onClick={() => setInspectorOpen(false)}>
                      <X size={13} />
                    </button>
                  </div>
                  <div className="inspector-row">
                    <span>Transcription</span>
                    <code>{sttEngine === 'deepgram-nova-3' ? 'Nova-3 Diarize' : sttEngine}</code>
                  </div>
                  <div className="inspector-row">
                    <span>Response Time</span>
                    <code>{lastLatencyMs ? `${lastLatencyMs}ms` : '—'}</code>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <label style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>Model</label>
                    <select
                      value={engineChoice}
                      onChange={(e) => setEngineChoice(e.target.value)}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--border-strong)',
                        background: '#ffffff',
                        fontSize: 12.5,
                        fontFamily: 'var(--font-sans)',
                      }}
                    >
                      <option value="auto">Auto Fastest (Groq 20B)</option>
                      <option value="groq-120b">Groq GPT-OSS 120B</option>
                      <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite</option>
                      <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash-Lite</option>
                    </select>
                  </div>
                  <a
                    href="/call"
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm"
                    style={{ textDecoration: 'none', justifyContent: 'center' }}
                  >
                    Open iPhone caller (/call)
                  </a>
                </div>
              )}
            </div>
          </div>
        </header>

        {!inSession ? (
          /* Clean, Uncluttered Pre-Call Setup (Custom Context First) */
          <main
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '12px 0 32px',
            }}
          >
            <div
              className="glass-card"
              style={{
                width: '100%',
                maxWidth: 600,
                padding: '38px 34px 32px',
                gap: 20,
                alignItems: 'center',
                textAlign: 'center',
              }}
            >
              <div className="hero-aura">
                <Mic size={26} strokeWidth={1.8} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <h1 className="hero-headline" style={{ fontSize: 'clamp(26px, 3.2vw, 34px)' }}>
                  What is this call about?
                </h1>
                <p className="hero-sub" style={{ fontSize: 14.5 }}>
                  Add brief context so Backtalk stays quiet during small talk and steps in the moment they push back.
                </p>
              </div>

              <textarea
                value={userContext}
                onChange={(e) => setUserContext(e.target.value)}
                rows={3}
                placeholder="e.g., My SF landlord kept $2,600 of my deposit after 28 days for painting with no receipts…"
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  borderRadius: 16,
                  border: '1px solid var(--border-strong)',
                  background: 'rgba(255, 255, 255, 0.9)',
                  fontFamily: 'var(--font-sans)',
                  fontSize: 14.5,
                  lineHeight: 1.5,
                  color: 'var(--ink)',
                  resize: 'none',
                  outline: 'none',
                  boxShadow: 'var(--shadow-xs)',
                }}
              />

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
                {QUICK_FILLS.map((q) => (
                  <button
                    key={q.label}
                    className="statute-chip"
                    style={{ fontFamily: 'var(--font-sans)', fontSize: 12 }}
                    onClick={() => setUserContext(q.text)}
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              <button className="btn btn-primary btn-lg" style={{ marginTop: 4 }} onClick={handleStart}>
                <Mic size={17} />
                Start listening
              </button>
            </div>
          </main>
        ) : (
          /* Active Live Call — ONLY Two Focused Guidance Views + Minimal Live Transcript */
          <main className="stage-grid" style={{ paddingTop: 4 }}>
            {/* Left: The Two Pure Views (What they're doing + What to say) */}
            <section className="glass-card" style={{ padding: 26, gap: 20, justifyContent: 'center' }}>
              {!advice ? (
                <div className="welcome-stage" style={{ padding: 20 }}>
                  <div className="hero-aura">
                    <Mic size={26} strokeWidth={1.8} />
                  </div>
                  <h2 style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.025em' }}>
                    {isAnalyzing ? 'Listening closely…' : 'Listening quietly'}
                  </h2>
                  <p className="hero-sub" style={{ fontSize: 14.5 }}>
                    No need to rush. Backtalk ignores greetings and small talk, and will surface clear guidance once an actual claim or objection comes up.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {/* VIEW 1: What they're doing (Tactics / Intent) */}
                  <div className="law-card" style={{ padding: '20px 22px', gap: 10 }}>
                    <div className="law-head">
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-secondary)' }}>
                        What they&apos;re doing · <strong style={{ color: 'var(--ink)' }}>{advice.tacticTitle}</strong>
                      </span>
                      {advice.lawReference && (
                        <span className="law-code" style={{ fontSize: 12, color: 'var(--indigo)' }}>
                          <Scale size={13} />
                          {advice.lawReference}
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: 15.5, lineHeight: 1.55, color: 'var(--ink)' }}>
                      {advice.whatTheyAreDoing}
                    </p>
                  </div>

                  {/* VIEW 2: What to say */}
                  <div className="prompt-card" style={{ padding: '26px 26px 22px' }}>
                    <div className="prompt-kicker">
                      <span>What to say</span>
                      <button className="btn btn-ghost btn-sm" onClick={handleCopySay}>
                        {copied ? <Check size={13} /> : <Copy size={13} />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className="prompt-quote">“{advice.whatToSay}”</div>
                  </div>
                </div>
              )}
            </section>

            {/* Right: Minimal Live Transcript & Mic Controls */}
            <section className="glass-card">
              <div className="call-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className={`live-dot ${liveAudio.isListening ? 'listening' : ''}`} />
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>Live Transcript</span>
                  {liveAudio.isListening && (
                    <div className="soundwave">
                      {WAVE_WEIGHTS.map((w, i) => (
                        <span
                          key={i}
                          style={{ height: `${Math.max(4, Math.round(4 + liveAudio.rmsLevel * 14 * w))}px` }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {liveAudio.diarizeActive && (
                    <button className="btn btn-ghost btn-sm" onClick={handleSwapSpeakers} title="Swap who is who">
                      <ArrowLeftRight size={13} />
                      Swap
                    </button>
                  )}
                  <button className="btn btn-danger-soft btn-sm" onClick={handleReset}>
                    <PhoneOff size={13} />
                    End
                  </button>
                </div>
              </div>

              <div className="thread-scroll" ref={listRef}>
                {transcript.length === 0 && !interimText && (
                  <p style={{ margin: 'auto 0', textAlign: 'center', fontSize: 13.5, color: 'var(--ink-muted)', padding: '0 16px' }}>
                    Put your call on speakerphone. Both sides will appear here automatically.
                  </p>
                )}

                {transcript.map((turn) => (
                  <div key={turn.id} className={`msg-wrap ${turn.speaker}`}>
                    <div className="msg-meta">
                      {turn.speaker === 'rep' ? 'Other party' : 'You'} · {turn.timestamp}
                    </div>
                    <div className="msg-bubble">{turn.text}</div>
                  </div>
                ))}

                {interimText && (
                  <div className={`msg-wrap ${activeSpeakerTag} interim`}>
                    <div className="msg-meta">
                      {activeSpeakerTag === 'rep' ? 'Other party' : 'You'}…
                    </div>
                    <div className="msg-bubble">{interimText}</div>
                  </div>
                )}

                {liveAudio.micError && (
                  <div style={{ fontSize: 12, color: 'var(--amber)', background: 'var(--amber-soft)', padding: '8px 12px', borderRadius: 10 }}>
                    {liveAudio.micError}
                  </div>
                )}
              </div>

              <div className="composer-dock">
                {!liveAudio.diarizeActive && (
                  <div className="segmented" style={{ alignSelf: 'flex-start', padding: 2 }}>
                    <button
                      className={`seg-btn ${activeSpeakerTag === 'rep' ? 'active' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={() => setActiveSpeakerTag('rep')}
                    >
                      Other party
                    </button>
                    <button
                      className={`seg-btn ${activeSpeakerTag === 'user' ? 'active' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={() => setActiveSpeakerTag('user')}
                    >
                      You
                    </button>
                  </div>
                )}

                <form className="composer-form" onSubmit={handleManualSubmit}>
                  <button
                    type="button"
                    className={`icon-circle ${liveAudio.isListening ? 'mic-active' : 'mic-idle'}`}
                    onClick={() => (liveAudio.isListening ? liveAudio.stop() : void liveAudio.start())}
                    title={liveAudio.isListening ? 'Pause microphone' : 'Resume microphone'}
                  >
                    {liveAudio.isListening ? <MicOff size={15} /> : <Mic size={15} />}
                  </button>
                  <input
                    className="composer-input"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Listening live — or type a line…"
                  />
                  <button type="submit" className="icon-circle send-btn" disabled={!draft.trim()}>
                    <ArrowUp size={16} />
                  </button>
                </form>
              </div>
            </section>
          </main>
        )}
      </div>
    </>
  );
}
