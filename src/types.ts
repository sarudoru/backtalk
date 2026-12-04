export type SpeakerRole = 'rep' | 'user' | 'system';

export type ScenarioId =
  | 'landlord-deposit'
  | 'health-insurance'
  | 'airline-refund'
  | 'debt-collector'
  | 'telecom-cancel'
  | 'custom';

export interface StatuteEntry {
  id: string;
  code: string;
  title: string;
  jurisdiction: string;
  summary: string;
  leverageLine: string;
  penalty: string;
  keywords: string[];
}

export interface ScenarioConfig {
  id: ScenarioId;
  label: string;
  shortLabel: string;
  opponentTitle: string;
  opponentName: string;
  companyName: string;
  summary: string;
  openingLine: string;
  repPersonaPrompt: string;
  sampleDisputeAmount: string;
  statutes: StatuteEntry[];
}

export interface TranscriptTurn {
  id: string;
  speaker: SpeakerRole;
  text: string;
  timestamp: string;
  isFinal: boolean;
}

export interface VerbalPromise {
  id: string;
  timestamp: string;
  quote: string;
  category: 'promise' | 'admission' | 'violation';
  significance: string;
}

export interface StatuteReceipt {
  code: string;
  title: string;
  penalty: string;
  whyItApplies: string;
}

export interface CounselUpdate {
  id: string;
  timestamp: string;
  severity: 'critical' | 'warning' | 'tactical' | 'win';
  tacticSpotted: string;
  tacticExplanation: string;
  sayThisNext: string;
  whisperHook: string; // Ultra-short 4-7 word hook for optional AirPod whisper
  alternateAngles: string[];
  statute: StatuteReceipt | null;
  newPromises: Array<{
    quote: string;
    category: 'promise' | 'admission' | 'violation';
    significance: string;
  }>;
  leverageDelta: number; // -10 to +25
  escalationTarget: string; // e.g., "SF Small Claims / CA AG"
  latencyMs: number;
  engineLabel?: string;
}

export interface LatencyMetrics {
  sttMs: number | null;
  counselMs: number | null;
  ttsMs: number | null;
  engine: 'deepgram-nova-3' | 'gemini-live' | 'web-speech' | 'sim';
  counselEngine: string;
  diarizeActive: boolean;
}
