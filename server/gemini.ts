import { GoogleGenAI } from '@google/genai';
import { SCENARIOS, getAllVocabHints } from './statutes';
import type { ScenarioId, TranscriptTurn } from '../src/types';

export type EngineChoice = 'auto' | 'groq-120b' | 'groq-20b' | 'gemini-3.5-flash-lite' | 'gemini-3.1-flash-lite';

function getGeminiKey(): string {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.GOOGLE_GENAI_API_KEY || '';
}

function getGroqKey(): string {
  return process.env.GROQ_API_KEY || '';
}

let cachedClient: GoogleGenAI | null = null;
let cachedBetaClient: GoogleGenAI | null = null;

export function getGenAI(): GoogleGenAI {
  if (!cachedClient) cachedClient = new GoogleGenAI({ apiKey: getGeminiKey() });
  return cachedClient;
}

export function getGenAIBeta(): GoogleGenAI {
  if (!cachedBetaClient) {
    cachedBetaClient = new GoogleGenAI({ apiKey: getGeminiKey(), apiVersion: 'v1beta' });
  }
  return cachedBetaClient;
}

export function hasGeminiKey(): boolean {
  return Boolean(getGeminiKey());
}
export function hasGroqKey(): boolean {
  return Boolean(getGroqKey());
}
export function hasDeepgramKey(): boolean {
  return Boolean(process.env.DEEPGRAM_API_KEY);
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

async function callGroqJSON(
  model: string,
  systemInstruction: string,
  userPrompt: string,
  maxTokens = 1200
): Promise<{ text: string; engineLabel: string }> {
  const apiKey = getGroqKey();
  if (!apiKey) throw new Error('GROQ_API_KEY missing');

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.2,
      max_tokens: maxTokens,
      reasoning_effort: 'low',
      response_format: { type: 'json_object' },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Groq ${model} failed (${res.status}): ${errText.slice(0, 140)}`);
  }

  const data: any = await res.json();
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error(`Groq ${model} returned empty content`);
  return { text: stripCodeFences(text), engineLabel: model.includes('20b') ? 'GROQ 20B' : 'GROQ 120B' };
}

async function callGeminiJSON(
  model: string,
  systemInstruction: string,
  userPrompt: string
): Promise<{ text: string; engineLabel: string }> {
  const ai = getGenAI();
  const resp = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction,
      temperature: 0.2,
      maxOutputTokens: 800,
      responseMimeType: 'application/json',
    },
  });
  if (!resp.text) throw new Error(`Gemini ${model} empty`);
  return { text: stripCodeFences(resp.text), engineLabel: model.toUpperCase() };
}

async function callFastestJSON(
  systemInstruction: string,
  userPrompt: string,
  preferred: EngineChoice = 'auto'
): Promise<{ text: string; engineLabel: string }> {
  const attempts: Array<() => Promise<{ text: string; engineLabel: string }>> = [];

  if (preferred === 'groq-120b') {
    attempts.push(() => callGroqJSON('openai/gpt-oss-120b', systemInstruction, userPrompt));
  } else if (preferred === 'gemini-3.5-flash-lite') {
    attempts.push(() => callGeminiJSON('gemini-3.5-flash-lite', systemInstruction, userPrompt));
  } else if (preferred === 'gemini-3.1-flash-lite') {
    attempts.push(() => callGeminiJSON('gemini-3.1-flash-lite', systemInstruction, userPrompt));
  } else if (hasGroqKey()) {
    attempts.push(() => callGroqJSON('openai/gpt-oss-20b', systemInstruction, userPrompt));
    attempts.push(() => callGroqJSON('openai/gpt-oss-120b', systemInstruction, userPrompt));
  }

  if (hasGroqKey() && preferred !== 'auto') {
    attempts.push(() => callGroqJSON('openai/gpt-oss-20b', systemInstruction, userPrompt));
  }
  if (hasGeminiKey()) {
    attempts.push(() => callGeminiJSON('gemini-3.5-flash-lite', systemInstruction, userPrompt));
  }

  let lastErr: unknown;
  for (const fn of attempts) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('No LLM backend succeeded');
}

// Fast phatic/small-talk filter so basic greetings NEVER trigger aggressive advice
const SMALL_TALK_REGEX =
  /^(hi|hello|hey|good morning|good afternoon|good evening|yes|yeah|yep|no|nope|okay|ok|sure|thanks|thank you|hold on|one second|one moment|just a second|can you hear me|how are you|speaking|this is [a-z]+|mm-hmm|uh-huh|alright|right|got it|bye|goodbye)[\s.,!?]*$/i;

function selectRelevantStatutes(contextAndSpeech: string): string {
  const lower = contextAndSpeech.toLowerCase();
  const all = Object.values(SCENARIOS).flatMap((s) => s.statutes);
  const scored = all
    .map((st) => {
      let score = 0;
      for (const kw of st.keywords) {
        if (lower.includes(kw.toLowerCase())) score += 2;
      }
      if (lower.includes(st.title.toLowerCase().split(' ')[0])) score += 1;
      return { st, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const picked = scored.length > 0 ? scored.map((x) => x.st) : all.slice(0, 6);
  return picked
    .map((s) => `- ${s.code} (${s.title}): ${s.summary} [Leverage: ${s.penalty}]`)
    .join('\n');
}

export interface CleanCounselResponse {
  shouldUpdate: boolean;
  tacticTitle: string;
  whatTheyAreDoing: string;
  whatToSay: string;
  lawReference: string | null;
  whisperHook: string;
  latencyMs: number;
  engineLabel: string;
}

export async function generateLiveCounsel(params: {
  userContext: string;
  transcript: TranscriptTurn[];
  latestUtterance: string;
  latestSpeaker: 'rep' | 'user';
  engine?: EngineChoice;
}): Promise<CleanCounselResponse> {
  const start = Date.now();
  const clean = params.latestUtterance.trim();

  // Instant zero-latency skip for greetings / filler / short acknowledgments
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  if (SMALL_TALK_REGEX.test(clean) || (wordCount <= 3 && !/no|can't|won't|policy|fee|owe|pay|denied|final|cancel/i.test(clean))) {
    return {
      shouldUpdate: false,
      tacticTitle: '',
      whatTheyAreDoing: '',
      whatToSay: '',
      lawReference: null,
      whisperHook: '',
      latencyMs: Date.now() - start,
      engineLabel: 'GATE',
    };
  }

  const recentTurns = params.transcript
    .slice(-8)
    .map((t) => `${t.speaker === 'rep' ? 'OTHER PARTY' : 'USER'}: ${t.text}`)
    .join('\n');

  const statuteContext = selectRelevantStatutes(`${params.userContext} ${recentTurns} ${clean}`);

  const systemInstruction = `You are Backtalk, a calm, sharp, real-time call advisor helping an ordinary consumer during a live phone call.

CRITICAL DISCIPLINE — NEVER CONFUSE THE USER WITH THE COMPANY, AND DO NOT BE OVER-EAGER:
0. SPEAKER ROLE CHECK (MOST IMPORTANT): You are ALWAYS on the CONSUMER's side (the person described in USER'S CONTEXT). Speaker labels from mic diarization can occasionally be flipped! Read the MEANING of the latest utterance:
   - If the latest utterance is clearly the CONSUMER speaking (asking why they were charged/denied, asking for their deposit/refund back, stating their own complaint, or asking a question to the company), you MUST return "shouldUpdate": false! NEVER answer the consumer's question from the company's perspective!
   - ONLY return "shouldUpdate": true when the OPPOSING / CORPORATE PARTY (landlord, insurer, airline, collector, support rep) makes an actual claim, refusal, policy excuse, fee/deduction assertion, deadline pushback, threat, denial, or concession.
1. Return "shouldUpdate": false for greetings, small talk, identity checks, hold requests, pleasantries, or neutral transitions ("Hi, how can I help?", "Let me check your account", "Thanks for calling", "Sure, one moment").
2. TONE: Calm, composed, polite, and grounded — NEVER rude, hostile, accusatory, or dramatic. Speak like a confident, respectful person who happens to know their rights.
3. Keep "whatTheyAreDoing" to 1-2 crisp, plain-English sentences explaining the opposing party's tactic or claim.
4. Keep "whatToSay" to 1-2 natural, polite-but-firm spoken sentences (under 30 words) for the CONSUMER to say back to the opposing party.
5. Only include "lawReference" (e.g. "CA Civ. Code § 1950.5(g)") when a verified law below genuinely applies to the claim just made. Otherwise set "lawReference": null. Never invent statute numbers.

USER'S CONTEXT FOR THIS CALL:
${params.userContext || 'General consumer support or negotiation call in California.'}

VERIFIED CONSUMER LAW REFERENCE (cite ONLY if genuinely applicable):
${statuteContext}

Output ONLY valid JSON with "speakerGuess" FIRST:
{
  "speakerGuess": "consumer" | "company",
  "shouldUpdate": boolean,
  "tacticTitle": "Short 2-4 word calm label (Title Case, e.g. 'Policy Deflection' or 'Deadline Violation')",
  "whatTheyAreDoing": "1-2 clear sentences explaining what the company/landlord is trying to achieve or deflect.",
  "whatToSay": "1-2 calm, firm, natural spoken sentences for the CONSUMER to respond with.",
  "lawReference": "Exact verified citation string if applicable, otherwise null",
  "whisperHook": "4-6 word quiet cue"
}`;

  const userPrompt = `RECENT CONVERSATION:
${recentTurns || '(Call just began)'}

LATEST SPOKEN LINE (determine from the words alone whether this is the CONSUMER or the COMPANY/LANDLORD):
"${clean}"

Return JSON now.`;

  const { text, engineLabel } = await callFastestJSON(systemInstruction, userPrompt, params.engine || 'auto');
  const parsed = JSON.parse(text);

  // Hard deterministic guard: NEVER advise against or answer the consumer's own lines!
  const isCompanySpeaking = parsed.speakerGuess === 'company';

  return {
    shouldUpdate: isCompanySpeaking && Boolean(parsed.shouldUpdate),
    tacticTitle: parsed.tacticTitle || '',
    whatTheyAreDoing: parsed.whatTheyAreDoing || '',
    whatToSay: parsed.whatToSay || '',
    lawReference: parsed.lawReference || null,
    whisperHook: parsed.whisperHook || '',
    latencyMs: Date.now() - start,
    engineLabel,
  };
}

// Standalone Realistic Phone Opponent Agent (runs on the user's iPhone at /call!)
export async function generatePhoneAgentReply(params: {
  personaPrompt: string;
  history: Array<{ role: 'agent' | 'caller'; text: string }>;
  callerSaid: string;
}): Promise<{ reply: string; latencyMs: number }> {
  const start = Date.now();
  const convo = params.history
    .slice(-10)
    .map((m) => `${m.role === 'agent' ? 'YOU' : 'CALLER'}: ${m.text}`)
    .join('\n');

  const systemInstruction = `${params.personaPrompt}

PHONE CALL RULES:
- You are on a real live phone call. Respond naturally like a real human on the phone — brief (1-3 natural spoken sentences), conversational, realistic.
- If the caller just says "Hello" or "Hi", answer normally like a real person picking up the phone (e.g., "Hi, this is Marcus from Apex Pacific Properties—how can I help you?"). Don't dump your whole argument until they bring it up!
- Once they bring up the dispute, push back realistically with corporate/landlord policy excuses.
- If they calmly cite specific real laws, deadlines, or regulators, gradually soften, get cautious, and eventually concede reasonably.
- Output ONLY JSON: {"reply": "exact spoken words, no stage directions or asterisks"}`;

  const userPrompt = `CALL SO FAR:
${convo || '(Phone just connected)'}

CALLER JUST SAID:
"${params.callerSaid}"

Reply naturally now.`;

  const { text } = await callFastestJSON(systemInstruction, userPrompt, 'auto');
  const parsed = JSON.parse(text);
  return {
    reply: parsed.reply || "Hello? Can you hear me alright?",
    latencyMs: Date.now() - start,
  };
}

export async function connectLiveTranscribeSession(callbacks: {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (err: string) => void;
  onClose: () => void;
}) {
  const ai = getGenAIBeta();
  return ai.live.connect({
    model: 'gemini-3.5-transcribe-live',
    config: {
      responseModalities: ['TEXT' as any],
      inputAudioTranscription: {
        mode: 'smart',
        languageCodes: ['en-US'],
        customVocabulary: getAllVocabHints(),
      } as any,
    },
    callbacks: {
      onopen: () => console.log('[Gemini Live Transcribe] WebSocket opened'),
      onmessage: (msg: any) => {
        const sc = msg?.serverContent;
        if (!sc) return;
        if (sc.interimInputTranscription?.text) callbacks.onInterim(sc.interimInputTranscription.text);
        if (sc.inputTranscription?.text) callbacks.onFinal(sc.inputTranscription.text);
      },
      onerror: (e: any) => callbacks.onError(String(e?.message || e)),
      onclose: () => callbacks.onClose(),
    },
  });
}
