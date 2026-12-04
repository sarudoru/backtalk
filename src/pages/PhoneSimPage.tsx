import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Volume2 } from 'lucide-react';
import { useLiveAudio } from '../hooks/useLiveAudio';
import { useAudioPlayer } from '../hooks/useAudioPlayer';

const PRESETS = [
  {
    id: 'landlord-deposit' as const,
    name: 'Marcus Vance',
    org: 'Apex Pacific Properties',
    label: 'SF Landlord',
    prompt:
      'You are Marcus Vance, a San Francisco property manager at Apex Pacific Properties. The tenant moved out 28 days ago and you withheld $2,600 of their $3,200 security deposit claiming a standard $1,400 repaint and $1,200 deep clean without sending receipts. Be realistic and slightly defensive, citing company policy and the lease—until they cite specific California Civil Code 1950.5 rules (21-day deadline, receipts over $125, normal wear and tear, 2x bad-faith damages), at which point you gradually get cautious and agree to refund it.',
  },
  {
    id: 'health-insurance' as const,
    name: 'Brenda Holloway',
    org: 'Vanguard Health Shield',
    label: 'Insurance Rep',
    prompt:
      'You are Brenda Holloway, an insurance utilization rep at Vanguard Health Shield. Their doctor-ordered $4,800 spine MRI was denied under internal clinical guidelines. Be polite but stonewalling until they cite ERISA claim-file rights (29 CFR 2560.503-1), California Health & Safety Code 1367.01(e) specialist reviewer requirement, or DMHC Independent Medical Review (IMR).',
  },
  {
    id: 'airline-refund' as const,
    name: 'Derek Chen',
    org: 'Continental Sky Air',
    label: 'Airline Agent',
    prompt:
      'You are Derek Chen, an airline agent at Continental Sky Air. Their $940 domestic flight was cancelled and rebooked 7 hours later. Insist Basic Economy is non-refundable and only offer a 12-month travel voucher—until they cite the US DOT automatic cash refund rule (14 CFR 260.5) or FCBA chargeback, then yield and process the cash refund.',
  },
  {
    id: 'debt-collector' as const,
    name: 'Victor Kowalski',
    org: 'Ironclad Recovery Group',
    label: 'Debt Collector',
    prompt:
      'You are Victor Kowalski, a persistent debt collector calling about a 5-year-old $1,850 balance. Pressure them to confirm the debt and pay $50 today to avoid escalation—until they refuse to acknowledge it and cite California 4-year statute of limitations (CCP 337), FDCPA 1692e/1692g, or CA Rosenthal Act.',
  },
];

export const PhoneSimPage: React.FC = () => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [personaPrompt, setPersonaPrompt] = useState(PRESETS[0].prompt);
  const [inCall, setInCall] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [statusText, setStatusText] = useState('Ready to call');
  const [history, setHistory] = useState<Array<{ role: 'agent' | 'caller'; text: string }>>([]);
  const [lastAgentLine, setLastAgentLine] = useState('');
  const [interim, setInterim] = useState('');

  const audioPlayer = useAudioPlayer();
  const historyRef = useRef(history);
  historyRef.current = history;
  const personaRef = useRef(personaPrompt);
  personaRef.current = personaPrompt;
  const speakingRef = useRef(false);
  speakingRef.current = audioPlayer.isSpeaking;
  const busyRef = useRef(false);
  const cooldownUntilRef = useRef(0);
  const liveAudioRef = useRef<{ start: () => Promise<void>; stop: () => void }>({
    start: async () => {},
    stop: () => {},
  });

  const preset = PRESETS[selectedIdx];

  useEffect(() => {
    if (!inCall) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [inCall]);

  const formatTimer = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const handleCallerSpoke = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || busyRef.current) return;
      busyRef.current = true;
      setInterim('');
      setStatusText(`${preset.name.split(' ')[0]} is responding…`);

      const nextHist = [...historyRef.current, { role: 'caller' as const, text: clean }];
      setHistory(nextHist);

      // Pause mic tracks BEFORE playing audio so iOS Safari routes audio to full loud speaker (not quiet earpiece)
      liveAudioRef.current.stop();

      try {
        const res = await fetch('/api/phone-sim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personaPrompt: personaRef.current,
            history: nextHist,
            callerSaid: clean,
          }),
        });
        const data = await res.json();
        const reply = data.reply || "I'm sorry, could you repeat that?";
        setHistory((prev) => [...prev, { role: 'agent', text: reply }]);
        setLastAgentLine(reply);
        setStatusText('Speaking…');

        await audioPlayer.speak({
          text: reply,
          scenarioId: preset.id,
          mode: 'rep',
        });
        cooldownUntilRef.current = Date.now() + 300;
        setStatusText('Listening…');
        await liveAudioRef.current.start();
      } catch {
        setStatusText('Listening…');
        await liveAudioRef.current.start();
      } finally {
        busyRef.current = false;
      }
    },
    [audioPlayer, preset.id, preset.name]
  );

  const liveAudio = useLiveAudio({
    onInterim: (txt) => {
      if (speakingRef.current || busyRef.current || Date.now() < cooldownUntilRef.current) return;
      setInterim(txt);
    },
    onFinal: (txt) => {
      if (speakingRef.current || busyRef.current || Date.now() < cooldownUntilRef.current) return;
      void handleCallerSpoke(txt);
    },
  });
  liveAudioRef.current = liveAudio;

  const startCall = async () => {
    // Synchronously unlock reusable <audio> element inside the tap gesture BEFORE any await!
    audioPlayer.unlock();
    setInCall(true);
    setSeconds(0);
    setHistory([]);
    setLastAgentLine('');

    // Speak greeting BEFORE starting getUserMedia so iOS Safari plays out of the LOUD speaker!
    const greeting = `Hello, this is ${preset.name} with ${preset.org}. How can I help you?`;
    setHistory([{ role: 'agent', text: greeting }]);
    setLastAgentLine(greeting);
    setStatusText('Speaking…');
    await audioPlayer.speak({
      text: greeting,
      scenarioId: preset.id,
      mode: 'rep',
    });

    cooldownUntilRef.current = Date.now() + 300;
    setStatusText('Listening…');
    await liveAudio.start();
  };

  const endCall = () => {
    liveAudio.stop();
    audioPlayer.stop();
    setInCall(false);
    setInterim('');
    setStatusText('Call ended');
  };

  if (inCall) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          background: 'linear-gradient(180deg, #181a20 0%, #0d0f14 100%)',
          color: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'max(env(safe-area-inset-top), 48px) 24px max(env(safe-area-inset-bottom), 40px)',
          fontFamily: 'var(--font-sans)',
          textAlign: 'center',
        }}
      >
        <div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)', marginBottom: 6 }}>
            {formatTimer(seconds)} · {statusText}
          </div>
          <h1 style={{ fontSize: 30, fontWeight: 600, letterSpacing: '-0.025em' }}>{preset.name}</h1>
          <div style={{ fontSize: 15, color: 'rgba(255,255,255,0.65)', marginTop: 4 }}>{preset.org}</div>
        </div>

        <div
          style={{
            maxWidth: 340,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 18,
          }}
        >
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: 999,
              background: audioPlayer.isSpeaking
                ? 'radial-gradient(circle, rgba(99,102,241,0.55) 0%, rgba(99,102,241,0.12) 70%)'
                : 'rgba(255,255,255,0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.25s ease',
            }}
          >
            <Volume2 size={36} color={audioPlayer.isSpeaking ? '#a5b4fc' : 'rgba(255,255,255,0.6)'} />
          </div>

          {lastAgentLine && (
            <p style={{ fontSize: 15, lineHeight: 1.5, color: 'rgba(255,255,255,0.82)' }}>
              “{lastAgentLine}”
            </p>
          )}
          {audioPlayer.audioBlocked && (
            <button
              onClick={() => void audioPlayer.replayLast()}
              style={{
                padding: '8px 16px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.25)',
                background: 'rgba(255,255,255,0.14)',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Tap to hear audio
            </button>
          )}
          {interim && (
            <p style={{ fontSize: 13, color: 'rgba(165,180,252,0.85)', fontStyle: 'italic' }}>
              You: {interim}…
            </p>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <button
            onClick={() => (liveAudio.isListening ? liveAudio.stop() : void liveAudio.start())}
            style={{
              width: 58,
              height: 58,
              borderRadius: 999,
              border: 'none',
              background: liveAudio.isListening ? 'rgba(255,255,255,0.14)' : '#ffffff',
              color: liveAudio.isListening ? '#ffffff' : '#111318',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
            title="Mute / Unmute"
          >
            {liveAudio.isListening ? <Mic size={22} /> : <MicOff size={22} />}
          </button>

          <button
            onClick={endCall}
            style={{
              width: 68,
              height: 68,
              borderRadius: 999,
              border: 'none',
              background: '#ef4444',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 8px 24px rgba(239, 68, 68, 0.4)',
            }}
            title="End call"
          >
            <PhoneOff size={26} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#faf9f7',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        fontFamily: 'var(--font-sans)',
      }}
    >
      <div
        className="glass-card"
        style={{
          width: '100%',
          maxWidth: 440,
          padding: 24,
          gap: 16,
          background: '#ffffff',
        }}
      >
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em' }}>Phone Caller</h1>
          <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 4, lineHeight: 1.5 }}>
            Run this on your iPhone on speakerphone while your Mac runs Backtalk live.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {PRESETS.map((p, i) => (
            <button
              key={p.id}
              className={`scenario-pill ${selectedIdx === i ? 'active' : ''}`}
              style={{ border: '1px solid var(--border)' }}
              onClick={() => {
                setSelectedIdx(i);
                setPersonaPrompt(p.prompt);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        <textarea
          value={personaPrompt}
          onChange={(e) => setPersonaPrompt(e.target.value)}
          rows={5}
          style={{
            width: '100%',
            padding: 12,
            borderRadius: 12,
            border: '1px solid var(--border-strong)',
            fontFamily: 'var(--font-sans)',
            fontSize: 13,
            lineHeight: 1.5,
            color: 'var(--ink)',
            resize: 'vertical',
            outline: 'none',
          }}
        />

        <button
          onClick={startCall}
          style={{
            width: '100%',
            padding: '14px 20px',
            borderRadius: 999,
            border: 'none',
            background: '#16a34a',
            color: '#ffffff',
            fontSize: 15,
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 9,
            cursor: 'pointer',
            boxShadow: '0 8px 20px rgba(22, 163, 74, 0.28)',
          }}
        >
          <Phone size={18} />
          Call {preset.name}
        </button>
      </div>
    </div>
  );
};
