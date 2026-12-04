import type { ScenarioId } from '../src/types';

function getElevenLabsKey(): string {
  return (
    process.env.ELEVENLABS_API_KEY ||
    process.env.ELEVEN_LABS_API_KEY ||
    process.env.ELEVEN_API_KEY ||
    ''
  );
}

export function hasElevenLabsKey(): boolean {
  return Boolean(getElevenLabsKey());
}

// Verified account voice IDs for crisp, distinct corporate personas
const SCENARIO_VOICES: Record<ScenarioId, string> = {
  'landlord-deposit': 'CwhRBWXzGAHq8TQ4Fs17', // Roger — sharp, smug property manager
  'health-insurance': 'EXAVITQu4vr4xnSDxMaL', // Sarah — polite, stonewalling claims rep
  'airline-refund': 'IKne3meq5aSn9XLyUdCD', // Charlie — brisk customer relations agent
  'debt-collector': 'N2lVS1w4EtoT3dr4eOWO', // Callum — husky, high-pressure collector
  'telecom-cancel': 'JBFqnCBsd6RMkjVDRZzb', // George — smooth corporate retention rep
  custom: 'CwhRBWXzGAHq8TQ4Fs17',
};

const WHISPER_VOICE_ID = 'FGY2WhTYpPnrIDTdsKH5'; // Laura — crisp, clear whisper counsel

// Latest ElevenLabs low-latency model: Eleven v4 Turbo (~197ms TTFB, far better prosody than v2.5!)
const PRIMARY_MODEL = 'eleven_v4_turbo';
const FALLBACK_MODEL = 'eleven_v3_conversational';

export async function fetchSpeechStreamResponse(params: {
  text: string;
  scenarioId?: ScenarioId;
  mode: 'rep' | 'whisper';
}): Promise<{ response: Response; ttfbMs: number; modelId: string }> {
  const apiKey = getElevenLabsKey();
  if (!apiKey) {
    throw new Error('ELEVENLABS_API_KEY not configured');
  }

  const voiceId =
    params.mode === 'whisper'
      ? WHISPER_VOICE_ID
      : SCENARIO_VOICES[params.scenarioId || 'landlord-deposit'] || SCENARIO_VOICES.custom;

  const callModel = async (modelId: string) => {
    const t0 = Date.now();
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream?output_format=mp3_44100_128`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: params.text,
        model_id: modelId,
        voice_settings:
          params.mode === 'whisper'
            ? { stability: 0.72, similarity_boost: 0.75, speed: 1.1 }
            : { stability: 0.45, similarity_boost: 0.8, speed: 1.05 },
      }),
    });
    return { response, ttfbMs: Date.now() - t0, modelId };
  };

  let result = await callModel(PRIMARY_MODEL);
  if (!result.response.ok) {
    result = await callModel(FALLBACK_MODEL);
  }

  if (!result.response.ok) {
    const errText = await result.response.text().catch(() => '');
    throw new Error(`ElevenLabs TTS failed (${result.response.status}): ${errText.slice(0, 180)}`);
  }

  return result;
}
