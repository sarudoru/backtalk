# Backtalk

**Real-time consumer counsel during live phone calls.**

Built at **Punk Software Hack Night: AI for Consumer Rights** (Imbue, San Francisco) · `#punksoftware`

---

## What It Does

Corporations have scripts, retention tiers, and legal departments. Ordinary people get put on hold and pressured into accepting vouchers, bogus fees, or unlawful deposit deductions because nobody can look up consumer protection law mid-phone-call.

**Backtalk** listens quietly to your live call on speakerphone and steps in **only when an actual claim, refusal, or tactic happens**—staying completely silent during greetings and small talk.

During the call, Backtalk shows just two calm, focused views:
1. **What they're doing** — plain-English breakdown of the corporate tactic or claim, with a verified California/Federal statute citation only when it genuinely applies.
2. **What to say** — a concise, polite-but-firm spoken response you can read aloud naturally.

## Architecture & Sub-Second Pipeline

* **Live Streaming STT & Speaker Diarization:** 16kHz PCM `AudioWorklet` → WebSocket → **Deepgram Nova-3 (`diarize=true`)** (automatic fallback to **Gemini 3.5 Transcribe Live** and browser Web Speech). Automatically separates the other party from you in real time.
* **Relevance Gate + Ultra-Fast Counsel (~380ms):** Two-stage gate (fast small-talk filter + model-level `shouldUpdate` check) powered by **Groq (`openai/gpt-oss-20b` / `120b`)** with **Gemini 3.5 / 3.1 Flash-Lite** fallback, grounded in verified California & Federal consumer statutes (`CA Civ. Code § 1950.5`, `ERISA 29 CFR § 2560.503-1`, `CA H&SC § 1367.01`, `US DOT 14 CFR § 260.5`, `FDCPA 15 U.S.C. § 1692e/g`, `CA CCP § 337`, `CA ARL § 17602`, `CA SB 478`).
* **Standalone Two-Device Acoustic Demo (`/call`):** Includes a realistic phone-caller app at `/call` powered by **ElevenLabs `eleven_v4_turbo`** (~200ms TTFB streaming) so you can call an AI landlord/insurer/airline on your iPhone speakerphone while your laptop runs Backtalk completely independently.

## Quick Start

```bash
bun install

# Set keys (or inject via Infisical)
export GROQ_API_KEY="..."
export DEEPGRAM_API_KEY="..."
export GEMINI_API_KEY="..."
export ELEVENLABS_API_KEY="..."

bun run build
bun run start
```

* **Backtalk Live App:** `http://localhost:3001/`
* **iPhone Caller Simulator (via HTTPS tunnel like `ngrok http 3001`):** `https://<your-tunnel>/call`
