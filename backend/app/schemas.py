from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


SpeakerId = Literal["party_a", "party_b"]
EvidenceOwner = Literal["party_a", "party_b", "neutral"]
DisputeType = Literal["factual", "preference", "mixed"]
ClaimStatus = Literal["verified", "contradicted", "unverified"]


# --- Request Models ---


class TurnInput(BaseModel):
    speaker: SpeakerId
    text: str | None = Field(default=None, description="Optional text statement or fallback transcript.")
    audio_base64: str | None = Field(default=None, description="Base64-encoded audio clip (no data: prefix).")
    audio_mime_type: str | None = Field(default="audio/webm", description="MIME type of audio_base64.")
    duration_seconds: float = Field(default=0.0, ge=0.0)


class EvidenceInput(BaseModel):
    image_base64: str = Field(description="Base64-encoded image (no data: prefix).")
    mime_type: str = Field(default="image/png")
    owner: EvidenceOwner = Field(
        default="neutral",
        description="Whose phone took the screenshot so chat bubbles map unambiguously to Party A / Party B.",
    )
    caption: str | None = None


class PulseRequest(BaseModel):
    turns: list[TurnInput] = Field(default_factory=list)
    evidence: list[EvidenceInput] = Field(default_factory=list, max_length=3)


class VerdictRequest(BaseModel):
    turns: list[TurnInput] = Field(min_length=1)
    evidence: list[EvidenceInput] = Field(default_factory=list, max_length=3)


class TranscribeRequest(BaseModel):
    audio_base64: str = Field(description="Base64-encoded audio clip (no data: prefix).")
    audio_mime_type: str = Field(default="audio/webm", description="MIME type of audio_base64.")


class TranscribeResponse(BaseModel):
    transcript: str
    is_silent: bool = False
    model_used: str = ""


class ClarifyRequest(BaseModel):
    turns: list[TurnInput] = Field(min_length=1)
    evidence: list[EvidenceInput] = Field(default_factory=list, max_length=3)


class ClarifyModelOutput(BaseModel):
    question: str = Field(description="One sharp, warm, neutral clarifying question in the couple's language using Party A / Party B.")
    directed_to: Literal["both", "party_a", "party_b"] = "both"
    why_it_matters: str = Field(description="Short 1-sentence note on which rubric axis this question helps clarify.")


class ClarifyResponse(BaseModel):
    question: str
    directed_to: Literal["both", "party_a", "party_b"]
    why_it_matters: str


# --- Internal Gemini Structured Output Schemas ---


class ExtractedClaim(BaseModel):
    claim: str = Field(description="Neutral, de-rhetoricized factual claim or need.")
    evidence_status: ClaimStatus = Field(
        description="Whether uploaded evidence verifies, contradicts, or does not cover this claim."
    )


class EvidenceFinding(BaseModel):
    evidence_index: int = Field(description="0-based index of the uploaded image.")
    summary: str = Field(description="Objective summary of what the screenshot/photo shows, using only Party A / Party B.")
    supports: Literal["party_a", "party_b", "both", "neither"]


class NeutralizedCase(BaseModel):
    detected_language: str = Field(
        description="Primary language/style spoken by the couple (e.g., 'English', 'Singlish / English', 'Mandarin Chinese', 'Malay')."
    )
    dispute_type: DisputeType = Field(
        description="'factual' for accountability/who-forgot-what, 'preference' for taste/comfort like aircon or dinner, 'mixed' for both."
    )
    topic_summary: str = Field(description="Short neutral 1-sentence summary of the dispute using only Party A and Party B.")
    party_a_claims: list[ExtractedClaim] = Field(min_length=1)
    party_b_claims: list[ExtractedClaim] = Field(min_length=1)
    evidence_findings: list[EvidenceFinding] = Field(default_factory=list)
    anonymization_notes: str = Field(
        description="Brief confirmation that real names/identifying details were stripped to Party A and Party B."
    )


class AxisScores(BaseModel):
    evidence_accuracy: float = Field(ge=0.0, le=10.0)
    prior_commitment: float = Field(ge=0.0, le=10.0)
    practicality_impact: float = Field(ge=0.0, le=10.0)
    constructiveness: float = Field(ge=0.0, le=10.0)


class RubricPassOutput(BaseModel):
    party_a: AxisScores
    party_b: AxisScores
    rationale: str = Field(description="Concise objective justification for the rubric scores.")


class WarmVerdictSynthesis(BaseModel):
    headline: str = Field(description="Cute, warm, witty 1-line ruling headline in the couple's language.")
    party_a_restatement: str = Field(description="Fair, empathetic steelman of Party A's perspective.")
    party_a_valid_points: list[str] = Field(min_length=1, max_length=4)
    party_b_restatement: str = Field(description="Fair, empathetic steelman of Party B's perspective.")
    party_b_valid_points: list[str] = Field(min_length=1, max_length=4)
    compromise: str = Field(description="Concrete, actionable middle ground for right now.")
    growth_tip: str = Field(description="Warm, constructive habit suggestion so the couple grows together next time.")
    shared_activity: str = Field(description="A small, fun 15-30 minute activity to do together right now.")
    kaya_signoff: str = Field(description="Playful, warm 1-sentence sign-off from Judge Kaya.")


class PulseModelOutput(BaseModel):
    party_a_pct: int = Field(ge=15, le=85, description="Live momentum percentage for Party A (15-85).")
    reaction: str = Field(description="Short, cute 1-sentence reaction from Judge Kaya reacting to the latest turn/evidence.")
    reasoning: str = Field(
        default="",
        description="1-2 concise sentences explaining WHY the score shifted (or stayed even) based on the latest turn/evidence, referencing Party A / Party B.",
    )
    mood: Literal["listening", "peeking", "surprised", "thinking"] = "listening"


# --- API Response Models ---


class PulseResponse(BaseModel):
    party_a_pct: int
    party_b_pct: int
    reaction: str
    reasoning: str = ""
    mood: Literal["listening", "peeking", "surprised", "thinking"]


class CriterionBreakdown(BaseModel):
    key: str
    label: str
    weight: float
    party_a_score: float
    party_b_score: float


class PassSummary(BaseModel):
    order: str
    party_a_pct: int
    party_b_pct: int
    party_a_weighted: float
    party_b_weighted: float
    rationale: str
    party_a_scores: AxisScores | None = None
    party_b_scores: AxisScores | None = None


class FairnessAudit(BaseModel):
    anonymized: bool = True
    anonymization_notes: str
    dispute_type: DisputeType
    weights_used: dict[str, float] = Field(default_factory=dict)
    divergence_threshold_pct: int = 15
    pass_1: PassSummary
    pass_2: PassSummary
    tie_breaker: PassSummary | None = None
    order_bias_delta: int = Field(description="Absolute percentage point difference between Pass 1 and Pass 2.")
    divergence_triggered: bool = False
    consistency_label: str


class VerdictResponse(BaseModel):
    party_a_pct: int
    party_b_pct: int
    detected_language: str
    dispute_type: DisputeType
    topic_summary: str
    headline: str
    party_a_restatement: str
    party_a_valid_points: list[str]
    party_b_restatement: str
    party_b_valid_points: list[str]
    compromise: str
    growth_tip: str
    shared_activity: str
    kaya_signoff: str
    scorecard: list[CriterionBreakdown]
    evidence_findings: list[EvidenceFinding]
    party_a_claims: list[ExtractedClaim]
    party_b_claims: list[ExtractedClaim]
    fairness_audit: FairnessAudit
