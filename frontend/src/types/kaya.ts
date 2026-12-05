export type SpeakerId = "party_a" | "party_b";
export type EvidenceOwner = "party_a" | "party_b" | "neutral";
export type DisputeType = "factual" | "preference" | "mixed";
export type KayaMood = "idle" | "listening" | "peeking" | "surprised" | "thinking" | "gavel";

export interface TurnClip {
  id: string;
  speaker: SpeakerId;
  text?: string;
  audio_base64?: string;
  audio_mime_type?: string;
  audio_url?: string;
  is_silent?: boolean;
  duration_seconds: number;
}

export interface TranscribeResponse {
  transcript: string;
  is_silent: boolean;
  model_used: string;
}

export interface EvidenceItem {
  id: string;
  preview_url: string;
  image_base64: string;
  mime_type: string;
  owner: EvidenceOwner;
  caption?: string;
}

export interface PulseResponse {
  party_a_pct: number;
  party_b_pct: number;
  reaction: string;
  reasoning?: string;
  mood: "listening" | "peeking" | "surprised" | "thinking";
}

export interface ExtractedClaim {
  claim: string;
  evidence_status: "verified" | "contradicted" | "unverified";
}

export interface EvidenceFinding {
  evidence_index: number;
  summary: string;
  supports: "party_a" | "party_b" | "both" | "neither";
}

export interface CriterionBreakdown {
  key: string;
  label: string;
  weight: number;
  party_a_score: number;
  party_b_score: number;
}

export interface AxisScores {
  evidence_accuracy: number;
  prior_commitment: number;
  practicality_impact: number;
  constructiveness: number;
}

export interface PassSummary {
  order: string;
  party_a_pct: number;
  party_b_pct: number;
  party_a_weighted: number;
  party_b_weighted: number;
  rationale: string;
  party_a_scores?: AxisScores | null;
  party_b_scores?: AxisScores | null;
}

export interface FairnessAudit {
  anonymized: boolean;
  anonymization_notes: string;
  dispute_type: DisputeType;
  weights_used?: Record<string, number>;
  divergence_threshold_pct?: number;
  pass_1: PassSummary;
  pass_2: PassSummary;
  tie_breaker?: PassSummary | null;
  order_bias_delta: number;
  divergence_triggered: boolean;
  consistency_label: string;
}

export interface VerdictResponse {
  party_a_pct: number;
  party_b_pct: number;
  detected_language: string;
  dispute_type: DisputeType;
  topic_summary: string;
  headline: string;
  party_a_restatement: string;
  party_a_valid_points: string[];
  party_b_restatement: string;
  party_b_valid_points: string[];
  compromise: string;
  growth_tip: string;
  shared_activity: string;
  kaya_signoff: string;
  scorecard: CriterionBreakdown[];
  evidence_findings: EvidenceFinding[];
  party_a_claims: ExtractedClaim[];
  party_b_claims: ExtractedClaim[];
  fairness_audit: FairnessAudit;
}

export interface DemoEvidenceItem {
  image_base64: string;
  mime_type: string;
  owner: EvidenceOwner;
  caption?: string;
}

export interface DemoCase {
  id: string;
  title: string;
  badge?: string;
  dispute_type?: DisputeType;
  language?: string;
  partner_a_name: string;
  partner_b_name: string;
  turns: Array<{
    speaker: SpeakerId;
    text: string;
    duration_seconds: number;
  }>;
  evidence?: DemoEvidenceItem[];
}
