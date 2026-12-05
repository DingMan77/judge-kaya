from __future__ import annotations

import asyncio
import json
import os
from typing import Any, TypeVar

from google import genai
from pydantic import BaseModel

from app.schemas import (
    ClarifyModelOutput,
    ClarifyRequest,
    ClarifyResponse,
    EvidenceInput,
    NeutralizedCase,
    PulseModelOutput,
    PulseRequest,
    PulseResponse,
    RubricPassOutput,
    TranscribeRequest,
    TranscribeResponse,
    TurnInput,
    VerdictRequest,
    VerdictResponse,
    WarmVerdictSynthesis,
)
from app.scorer import aggregate_dual_passes, needs_tie_breaker

T = TypeVar("T", bound=BaseModel)

MAIN_MODEL = os.getenv("KAYA_MAIN_MODEL", "gemini-4-hydrogen")
PULSE_MODEL = os.getenv("KAYA_PULSE_MODEL", "gemini-3.5-flash-lite")
TRANSCRIBE_MODEL = os.getenv("KAYA_TRANSCRIBE_MODEL", "gemini-3.5-transcribe")


def _normalize_audio_mime(mime_type: str | None) -> str:
    """Normalize browser MediaRecorder MIME types to Gemini-supported audio MIME types."""
    clean = (mime_type or "audio/webm").split(";")[0].strip().lower()
    if clean in ("audio/mp4", "video/mp4", "audio/x-m4a"):
        return "audio/m4a"
    if clean == "video/webm":
        return "audio/webm"
    return clean or "audio/webm"


def _get_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Add it to your .env file locally or GCP Secret Manager on Cloud Run."
        )
    return genai.Client(api_key=api_key)


def _strip_data_url(b64: str) -> str:
    if "," in b64 and b64.startswith("data:"):
        return b64.split(",", 1)[1]
    return b64


def _build_multimodal_inputs(
    turns: list[TurnInput],
    evidence: list[EvidenceInput],
    instruction_header: str,
) -> list[dict[str, Any]]:
    parts: list[dict[str, Any]] = [{"type": "text", "text": instruction_header}]

    for idx, turn in enumerate(turns, start=1):
        speaker_label = "Party A" if turn.speaker == "party_a" else "Party B"
        has_text = bool(turn.text and turn.text.strip())
        if has_text:
            parts.append(
                {
                    "type": "text",
                    "text": f"[Turn {idx} — {speaker_label}]: {turn.text.strip()}",
                }
            )
        elif turn.audio_base64:
            parts.append(
                {
                    "type": "text",
                    "text": f"[Turn {idx} — {speaker_label} (voice recording, {turn.duration_seconds:.1f}s)]:",
                }
            )
            parts.append(
                {
                    "type": "audio",
                    "data": _strip_data_url(turn.audio_base64),
                    "mime_type": _normalize_audio_mime(turn.audio_mime_type),
                }
            )

    for idx, ev in enumerate(evidence):
        if ev.owner == "party_a":
            owner_note = (
                "Screenshot from Party A's phone: right-side outgoing chat bubbles are Party A, "
                "left-side incoming bubbles are Party B. Ignore real names in the header."
            )
        elif ev.owner == "party_b":
            owner_note = (
                "Screenshot from Party B's phone: right-side outgoing chat bubbles are Party B, "
                "left-side incoming bubbles are Party A. Ignore real names in the header."
            )
        else:
            owner_note = "Neutral photo, receipt, or booking screenshot."
        caption = f" Caption: {ev.caption}" if ev.caption else ""
        parts.append(
            {
                "type": "text",
                "text": f"[Evidence #{idx}]: {owner_note}{caption}",
            }
        )
        parts.append(
            {
                "type": "image",
                "data": _strip_data_url(ev.image_base64),
                "mime_type": ev.mime_type or "image/png",
            }
        )

    return parts


def _call_structured_sync(
    *,
    model: str,
    system_instruction: str,
    inputs: str | list[dict[str, Any]],
    schema_model: type[T],
    temperature: float = 0.0,
) -> T:
    client = _get_client()
    interaction = client.interactions.create(
        model=model,
        system_instruction=system_instruction,
        input=inputs,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": schema_model.model_json_schema(),
        },
        generation_config={"temperature": temperature},
        store=False,
    )
    if not interaction.output_text:
        raise RuntimeError("Gemini returned an empty response.")
    return schema_model.model_validate_json(interaction.output_text)


async def _call_structured(
    *,
    model: str,
    system_instruction: str,
    inputs: str | list[dict[str, Any]],
    schema_model: type[T],
    temperature: float = 0.0,
) -> T:
    return await asyncio.to_thread(
        _call_structured_sync,
        model=model,
        system_instruction=system_instruction,
        inputs=inputs,
        schema_model=schema_model,
        temperature=temperature,
    )


# --- Public Service Functions ---


def _transcribe_audio_sync(audio_b64: str, mime_type: str) -> TranscribeResponse:
    client = _get_client()
    clean_b64 = _strip_data_url(audio_b64)
    norm_mime = _normalize_audio_mime(mime_type)

    # Try dedicated Gemini 3.5 Transcribe first (fast, auto-detects multilingual/code-switching)
    try:
        interaction = client.interactions.create(
            model=TRANSCRIBE_MODEL,
            input=[{"type": "audio", "data": clean_b64, "mime_type": norm_mime}],
            generation_config={"transcription_config": {"mode": "verbatim"}},
            store=False,
        )
        text = (interaction.output_text or "").strip()
        return TranscribeResponse(
            transcript=text,
            is_silent=(len(text) == 0),
            model_used=TRANSCRIBE_MODEL,
        )
    except Exception:
        # Fallback to MAIN_MODEL multimodal transcription
        interaction = client.interactions.create(
            model=MAIN_MODEL,
            system_instruction=(
                "Transcribe the audio clip verbatim in the exact language(s) spoken (including Singlish, Mandarin, Malay, or code-switching). "
                "Output ONLY the spoken words. If the audio is silent, empty, or only background noise with no speech, output exactly: [SILENT]"
            ),
            input=[
                {"type": "text", "text": "Transcribe this voice clip:"},
                {"type": "audio", "data": clean_b64, "mime_type": norm_mime},
            ],
            generation_config={"temperature": 0.0},
            store=False,
        )
        raw = (interaction.output_text or "").strip()
        is_silent = (not raw) or raw.upper() == "[SILENT]"
        return TranscribeResponse(
            transcript="" if is_silent else raw,
            is_silent=is_silent,
            model_used=MAIN_MODEL,
        )


async def transcribe_audio(request: TranscribeRequest) -> TranscribeResponse:
    """Transcribe a single recorded voice clip immediately so the user sees what Judge Kaya heard."""
    return await asyncio.to_thread(
        _transcribe_audio_sync,
        request.audio_base64,
        request.audio_mime_type,
    )


async def evaluate_clarify(request: ClarifyRequest) -> ClarifyResponse:
    """Ask 1 sharp, warm, neutral clarifying question to resolve the biggest missing fact before ruling."""
    system_instruction = (
        "You are Judge Kaya, a cute, warm, witty neutral mediator preparing to rule on a couple's everyday debate. "
        "Review all turns and evidence submitted so far, identify the single biggest missing fact, prior agreement, or ambiguity "
        "that would make your 4-axis objective rubric fairer, and ask ONE concise, warm, neutral clarifying question "
        "(under 24 words) in the couple's language. Never use real names—refer strictly to Party A / Party B. "
        "Also include a brief 1-sentence why_it_matters note."
    )
    inputs = _build_multimodal_inputs(
        request.turns,
        request.evidence,
        "Spot the most important missing fact or ambiguity and ask 1 neutral clarifying question:",
    )
    result = await _call_structured(
        model=PULSE_MODEL,
        system_instruction=system_instruction,
        inputs=inputs,
        schema_model=ClarifyModelOutput,
        temperature=0.3,
    )
    return ClarifyResponse(
        question=result.question,
        directed_to=result.directed_to,
        why_it_matters=result.why_it_matters,
    )


async def evaluate_pulse(request: PulseRequest) -> PulseResponse:
    """Fast live balance-scale pulse between turns using a lightweight Gemini model."""
    if not request.turns and not request.evidence:
        return PulseResponse(
            party_a_pct=50,
            party_b_pct=50,
            reaction="Tap a button to share your side—Judge Kaya's ears are ready!",
            mood="listening",
        )

    system_instruction = (
        "You are Judge Kaya, a cute, warm, witty neutral mediator watching a couple's friendly debate unfold live. "
        "Re-evaluate ALL turns and evidence submitted so far—paying special attention to what the LATEST turn or exhibit added—and "
        "estimate the updated balance (party_a_pct between 15 and 85; 50 means even).\n"
        "Return:\n"
        "1. reaction: A super short, cute 1-sentence reaction (under 18 words) in the couple's language.\n"
        "2. reasoning: 1-2 crisp, transparent sentences explaining WHY the balance moved (or stayed even) after the latest turn, citing specific facts, evidence, practicality, or constructiveness.\n"
        "Never use real names—refer strictly to Party A / Party B. Never be harsh or mocking.\n"
        "STRICT FAIRNESS RULES:\n"
        "- If a recording is silent, empty, background noise, or says nothing substantive, give that speaker ZERO advantage (keep 50 if neither has substance, or tip away if the other side made a real point) and playfully ask them to share what actually happened.\n"
        "- If a speaker only makes a personal attack, insult, or hostile remark with no facts or constructive need (e.g., 'I don't like you', 'you're annoying'), tip the scale AGAINST them (never in their favor) and explain in reasoning that hostility lowers constructiveness."
    )
    inputs = _build_multimodal_inputs(
        request.turns,
        request.evidence,
        f"There are now {len(request.turns)} turn(s) and {len(request.evidence)} exhibit(s). Re-weigh the full case and explain why the balance moves after the latest input:",
    )

    result = await _call_structured(
        model=PULSE_MODEL,
        system_instruction=system_instruction,
        inputs=inputs,
        schema_model=PulseModelOutput,
        temperature=0.3,
    )
    return PulseResponse(
        party_a_pct=result.party_a_pct,
        party_b_pct=100 - result.party_a_pct,
        reaction=result.reaction,
        reasoning=result.reasoning,
        mood=result.mood,
    )


async def _stage1_neutralize(request: VerdictRequest) -> NeutralizedCase:
    system_instruction = (
        "You are an objective legal clerk preparing an anonymized case brief for Judge Kaya. "
        "Your job is to eliminate rhetoric, eloquence bias, speaking-length bias, accent/language bias, and name/gender bias.\n"
        "Rules:\n"
        "1. Replace ALL real names, pet names, and gendered pronouns with strictly 'Party A' and 'Party B'.\n"
        "2. Transcribe and distill every voice clip and text turn into neutral, plain-English factual claims and practical needs. "
        "If an audio clip is silent/unintelligible or a turn contains only an insult/hostility with no factual claim (e.g., 'I don't like you'), explicitly record it as '[No substantive claim: silent audio]' or '[Hostile remark with no factual basis]'—never invent valid claims they didn't make.\n"
        "3. Carefully inspect every uploaded screenshot/photo using its phone-owner attribution tag. "
        "Cross-check claims against the evidence and tag each claim as 'verified', 'contradicted', or 'unverified'.\n"
        "4. Detect the couple's primary language/style (e.g., English, Singlish, Mandarin, Malay, mixed) so the final verdict can match it.\n"
        "5. Classify the dispute_type: 'factual' (who forgot/promised/did what), 'preference' (aircon temp, dinner choice, comfort), or 'mixed'."
    )
    inputs = _build_multimodal_inputs(
        request.turns,
        request.evidence,
        "Analyze all turns and evidence below and produce the anonymized, neutralized case brief:",
    )
    return await _call_structured(
        model=MAIN_MODEL,
        system_instruction=system_instruction,
        inputs=inputs,
        schema_model=NeutralizedCase,
        temperature=0.0,
    )


def _format_case_for_rubric(case: NeutralizedCase, first: str) -> str:
    """Present the neutralized case with either Party A first or Party B first."""
    if first == "party_a":
        sections = [
            ("First Speaker — Party A", case.party_a_claims),
            ("Second Speaker — Party B", case.party_b_claims),
        ]
    else:
        sections = [
            ("First Speaker — Party B", case.party_b_claims),
            ("Second Speaker — Party A", case.party_a_claims),
        ]

    payload = {
        "dispute_type": case.dispute_type,
        "topic_summary": case.topic_summary,
        "sides_in_presentation_order": [
            {
                "label": label,
                "claims": [c.model_dump() for c in claims],
            }
            for label, claims in sections
        ],
        "evidence_findings": [e.model_dump() for e in case.evidence_findings],
    }
    return json.dumps(payload, indent=2, ensure_ascii=False)


async def _stage2_score_pass(case: NeutralizedCase, first: str) -> RubricPassOutput:
    system_instruction = (
        "You are an objective, strictly impartial arbitration scorer. "
        "Score Party A and Party B independently from 0.0 to 10.0 on four objective axes:\n"
        "- evidence_accuracy: How well their claims align with verified facts, timestamps, and screenshots (5.0 if no evidence applies).\n"
        "- prior_commitment: Whether they honored prior agreements/expectations (higher = honored commitments; lower = broke/forgot a commitment).\n"
        "- practicality_impact: How reasonable, practical, and fair their ask is in terms of effort, comfort, and real-world impact.\n"
        "- constructiveness: How clearly they communicated and showed accountability or openness to compromise.\n\n"
        "CRITICAL: Ignore presentation order completely. Always map scores strictly back to the correct keys ('party_a' and 'party_b'). "
        "Do NOT reward verbosity or eloquence. "
        "If a party gave silent/empty audio or only personal insults/hostility (e.g., 'I don't like you') with no facts or constructive needs, score them LOW (0.5-2.5 on constructiveness and 1.0-3.0 on practicality_impact/evidence_accuracy) so silence or hostility never wins. "
        "Be calibrated—ordinary substantive disagreements usually score between 3.5 and 8.5."
    )
    prompt = (
        "Score Party A and Party B objectively on the 4-axis rubric based ONLY on this anonymized case brief:\n\n"
        + _format_case_for_rubric(case, first=first)
    )
    return await _call_structured(
        model=MAIN_MODEL,
        system_instruction=system_instruction,
        inputs=prompt,
        schema_model=RubricPassOutput,
        temperature=0.0,
    )


def _format_case_for_tie_breaker(case: NeutralizedCase) -> str:
    """Present Party A and Party B neutrally side-by-side without first/second speaker framing."""
    payload = {
        "dispute_type": case.dispute_type,
        "topic_summary": case.topic_summary,
        "side_by_side_claims": {
            "party_a": [c.model_dump() for c in case.party_a_claims],
            "party_b": [c.model_dump() for c in case.party_b_claims],
        },
        "evidence_findings": [e.model_dump() for e in case.evidence_findings],
    }
    return json.dumps(payload, indent=2, ensure_ascii=False)


async def _stage2_tie_breaker_pass(case: NeutralizedCase) -> RubricPassOutput:
    """Dedicated neutral side-by-side tie-breaker pass triggered when swapped-order passes diverge >15%."""
    system_instruction = (
        "You are an impartial senior tie-breaker arbitrator resolving an order-sensitivity discrepancy between two prior passes. "
        "Party A and Party B are presented neutrally side-by-side with no first-speaker or second-speaker framing. "
        "Score Party A and Party B independently from 0.0 to 10.0 on four objective axes:\n"
        "- evidence_accuracy: How well their claims align with verified facts, timestamps, and screenshots (5.0 if no evidence applies).\n"
        "- prior_commitment: Whether they honored prior agreements/expectations (higher = honored commitments; lower = broke/forgot a commitment).\n"
        "- practicality_impact: How reasonable, practical, and fair their ask is in terms of effort, comfort, and real-world impact.\n"
        "- constructiveness: How clearly they communicated and showed accountability or openness to compromise.\n\n"
        "CRITICAL: Break the order-sensitivity tie impartially based purely on the factual merits and evidence. "
        "Always map scores strictly to 'party_a' and 'party_b'. Do NOT reward verbosity or eloquence."
    )
    prompt = (
        "Break the order-sensitivity tie impartially and score Party A and Party B side-by-side on the 4-axis rubric:\n\n"
        + _format_case_for_tie_breaker(case)
    )
    return await _call_structured(
        model=MAIN_MODEL,
        system_instruction=system_instruction,
        inputs=prompt,
        schema_model=RubricPassOutput,
        temperature=0.0,
    )


async def _stage3_synthesize_verdict(
    case: NeutralizedCase,
    party_a_pct: int,
    party_b_pct: int,
    scorecard_summary: list[dict[str, Any]],
) -> WarmVerdictSynthesis:
    system_instruction = (
        "You are Judge Kaya—a cute, warm, witty, cozy relationship peacekeeper (think kaya-toast warmth with a tiny wooden gavel). "
        "Your goal is NOT to shame a 'loser', but to help the couple feel heard, laugh a little, and grow together.\n"
        f"IMPORTANT: Write your entire response in the couple's detected language/style: {case.detected_language}. "
        "Always refer to the partners strictly as 'Party A' and 'Party B' (the app will gently replace those with their nicknames on screen).\n"
        "Respect the locked objective split and scorecard provided—do not invent a different percentage."
    )
    prompt = json.dumps(
        {
            "locked_split": {"party_a_pct": party_a_pct, "party_b_pct": party_b_pct},
            "dispute_type": case.dispute_type,
            "topic_summary": case.topic_summary,
            "party_a_claims": [c.model_dump() for c in case.party_a_claims],
            "party_b_claims": [c.model_dump() for c in case.party_b_claims],
            "evidence_findings": [e.model_dump() for e in case.evidence_findings],
            "objective_scorecard": scorecard_summary,
        },
        indent=2,
        ensure_ascii=False,
    )
    return await _call_structured(
        model=MAIN_MODEL,
        system_instruction=system_instruction,
        inputs=f"Write Judge Kaya's warm, fair verdict and couple growth tips for this case:\n\n{prompt}",
        schema_model=WarmVerdictSynthesis,
        temperature=0.5,
    )


async def run_full_verdict(request: VerdictRequest) -> VerdictResponse:
    """Execute the full 3-stage Judge Kaya pipeline with parallel swapped-order debiasing."""
    # Stage 1: Anonymize, transcribe, inspect evidence, and extract neutral claims
    case = await _stage1_neutralize(request)

    # Stage 2: Run swapped-order rubric scoring in parallel
    pass_1, pass_2 = await asyncio.gather(
        _stage2_score_pass(case, first="party_a"),
        _stage2_score_pass(case, first="party_b"),
    )

    # Automatic neutral tie-breaker pass if the two orders diverge by > 15 percentage points
    tie_breaker: RubricPassOutput | None = None
    if needs_tie_breaker(pass_1, pass_2, case.dispute_type):
        tie_breaker = await _stage2_tie_breaker_pass(case)

    party_a_pct, party_b_pct, scorecard, fairness_audit = aggregate_dual_passes(
        pass_1=pass_1,
        pass_2=pass_2,
        dispute_type=case.dispute_type,
        anonymization_notes=case.anonymization_notes,
        tie_breaker=tie_breaker,
    )

    # Stage 3: Warm Judge Kaya synthesis in the couple's language
    synthesis = await _stage3_synthesize_verdict(
        case=case,
        party_a_pct=party_a_pct,
        party_b_pct=party_b_pct,
        scorecard_summary=[c.model_dump() for c in scorecard],
    )

    return VerdictResponse(
        party_a_pct=party_a_pct,
        party_b_pct=party_b_pct,
        detected_language=case.detected_language,
        dispute_type=case.dispute_type,
        topic_summary=case.topic_summary,
        headline=synthesis.headline,
        party_a_restatement=synthesis.party_a_restatement,
        party_a_valid_points=synthesis.party_a_valid_points,
        party_b_restatement=synthesis.party_b_restatement,
        party_b_valid_points=synthesis.party_b_valid_points,
        compromise=synthesis.compromise,
        growth_tip=synthesis.growth_tip,
        shared_activity=synthesis.shared_activity,
        kaya_signoff=synthesis.kaya_signoff,
        scorecard=scorecard,
        evidence_findings=case.evidence_findings,
        party_a_claims=case.party_a_claims,
        party_b_claims=case.party_b_claims,
        fairness_audit=fairness_audit,
    )
