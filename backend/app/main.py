from __future__ import annotations

import os
import re
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.demo_data import DEMO_CASES
from app.gemini_service import evaluate_clarify, evaluate_pulse, run_full_verdict, transcribe_audio
from app.schemas import (
    AxisScores,
    ClarifyRequest,
    ClarifyResponse,
    EvidenceFinding,
    EvidenceInput,
    ExtractedClaim,
    PulseRequest,
    PulseResponse,
    RubricPassOutput,
    SpeakerId,
    TranscribeRequest,
    TranscribeResponse,
    TurnInput,
    VerdictRequest,
    VerdictResponse,
)
from app.scorer import aggregate_dual_passes

# Load local .env if present (Cloud Run injects env vars directly from Secret Manager)
load_dotenv(Path(__file__).resolve().parents[2] / ".env")
load_dotenv()

app = FastAPI(
    title="Judge Kaya API",
    description="Warm, fair, objective multimodal AI mediator powered by Gemini 4 on Cloud Run.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _has_substantive_turn(turns: list[TurnInput], speaker: SpeakerId) -> bool:
    return any(
        t.speaker == speaker and ((t.text is not None and bool(t.text.strip())) or bool(t.audio_base64))
        for t in turns
    )


def _validate_verdict_turns(turns: list[TurnInput]) -> None:
    if not (_has_substantive_turn(turns, "party_a") and _has_substantive_turn(turns, "party_b")):
        raise HTTPException(
            status_code=400,
            detail="Both Partner A and Partner B need to share at least one voice clip or statement before Judge Kaya can rule.",
        )


def _build_mock_verdict(
    case_id: str = "aircon-war",
    evidence_count: int = 0,
    request: VerdictRequest | None = None,
) -> VerdictResponse:
    """Build a scenario-aware showcase verdict using the real deterministic Python scorer."""
    if case_id == "dinner-booking":
        p1 = RubricPassOutput(
            party_a=AxisScores(evidence_accuracy=5.0, prior_commitment=5.5, practicality_impact=6.0, constructiveness=6.0),
            party_b=AxisScores(evidence_accuracy=8.0, prior_commitment=6.5, practicality_impact=6.5, constructiveness=7.0),
            rationale="Chat screenshot confirms Friday ramen was agreed, but neither side assigned booking responsibility.",
        )
        p2 = RubricPassOutput(
            party_a=AxisScores(evidence_accuracy=5.0, prior_commitment=5.5, practicality_impact=6.0, constructiveness=6.5),
            party_b=AxisScores(evidence_accuracy=7.5, prior_commitment=6.5, practicality_impact=6.5, constructiveness=7.0),
            rationale="Swapped order aligns: Exhibit #0 corroborates Party B's recollection that no booking owner was named.",
        )
        a_pct, b_pct, scorecard, audit = aggregate_dual_passes(
            pass_1=p1,
            pass_2=p2,
            dispute_type="factual",
            anonymization_notes="All names and chat header handles stripped to Party A / Party B prior to swapped-order scoring.",
        )
        exhibit_count = max(1, evidence_count)
        findings = [
            EvidenceFinding(
                evidence_index=0,
                summary="Wednesday 8:14 PM chat screenshot (from Party B's phone) shows Party A asking 'Ramen on Friday night?' and Party B replying 'Sounds good!' with no mention of who would book.",
                supports="party_b",
            )
        ]
        for idx in range(1, exhibit_count):
            findings.append(
                EvidenceFinding(
                    evidence_index=idx,
                    summary=f"Additional submitted exhibit #{idx} reviewed for timeline context; no explicit reservation owner specified.",
                    supports="neither",
                )
            )
        return VerdictResponse(
            party_a_pct=a_pct,
            party_b_pct=b_pct,
            detected_language="English",
            dispute_type="factual",
            topic_summary="Disagreement over who was responsible for booking Friday night ramen after a 45-minute queue.",
            headline="No booking owner in the chat—Party B edges ahead on the receipts!",
            party_a_restatement="Party A checked in ahead of time on Wednesday and reasonably hoped Friday dinner logistics were locked in.",
            party_a_valid_points=[
                "Initiated the Wednesday check-in so Friday plans wouldn't slip through the cracks.",
                "Waiting 45 minutes hungry outside a ramen shop is genuinely frustrating.",
            ],
            party_b_restatement="Party B agreed enthusiastically to going, and the Wednesday screenshot confirms nobody explicitly assigned the reservation task.",
            party_b_valid_points=[
                "Chat exhibit verifies 'Sounds good!' was a confirmation of attendance, not a promise to book.",
                "Restaurant picker usually clarifies whether a booking is needed.",
            ],
            compromise="Adopt the 'Picker Books or Passes the Baton' rule: whoever picks the spot either reserves it or sends a 1-line 'Can you book for 7:30?' message.",
            growth_tip="Turn implicit assumptions into tiny explicit handoffs—one extra sentence beats a 45-minute queue every time.",
            shared_activity="Share a cozy dessert or bubble tea together and bookmark 3 no-queue backup spots in a shared map list.",
            kaya_signoff="Receipts checked, noodles respected—next time, lock the table before the broth boils!",
            scorecard=scorecard,
            evidence_findings=findings,
            party_a_claims=[
                ExtractedClaim(claim="Confirmed Friday ramen plans on Wednesday night", evidence_status="verified"),
                ExtractedClaim(claim="Party B agreed to make the restaurant reservation", evidence_status="contradicted"),
            ],
            party_b_claims=[
                ExtractedClaim(claim="Replied 'Sounds good!' without being asked to book", evidence_status="verified"),
                ExtractedClaim(claim="Party A chose the restaurant", evidence_status="unverified"),
            ],
            fairness_audit=audit,
        )

    if case_id == "singlish-chores":
        p1 = RubricPassOutput(
            party_a=AxisScores(evidence_accuracy=6.0, prior_commitment=5.0, practicality_impact=6.5, constructiveness=8.0),
            party_b=AxisScores(evidence_accuracy=6.5, prior_commitment=7.5, practicality_impact=7.5, constructiveness=7.0),
            rationale="Party B carried the full chore load when Party A's break ran long, though Party A owned up constructively and offered a fair split.",
        )
        p2 = RubricPassOutput(
            party_a=AxisScores(evidence_accuracy=6.0, prior_commitment=5.5, practicality_impact=6.5, constructiveness=8.0),
            party_b=AxisScores(evidence_accuracy=6.5, prior_commitment=7.0, practicality_impact=7.5, constructiveness=7.0),
            rationale="Swapped order stays tightly aligned: Party B's workload impact slightly outweighs Party A's breakfast run, with high constructiveness from both.",
        )
        a_pct, b_pct, scorecard, audit = aggregate_dual_passes(
            pass_1=p1,
            pass_2=p2,
            dispute_type="mixed",
            anonymization_notes="Names and Singlish/Mandarin speaker cues anonymized to Party A / Party B before dual-order rubric scoring.",
        )
        return VerdictResponse(
            party_a_pct=a_pct,
            party_b_pct=b_pct,
            detected_language="Singlish / Mandarin",
            dispute_type="mixed",
            topic_summary="Balancing Saturday morning kopi-and-breakfast runs against timely shared household chores.",
            headline="Kopi run gets full love, but 2-hour gaming break kenna slight penalty lah!",
            party_a_restatement="Party A wakes up early every Saturday to buy kopi peng and kaya toast for both partners and just wants a quick breather before mopping.",
            party_a_valid_points=[
                "Waking up early for breakfast (买早餐) is a genuinely sweet weekly habit.",
                "Owned up right away to losing track of time and proposed a timer + fair chore split.",
            ],
            party_b_restatement="Party B truly appreciates the breakfast run, but got stuck doing laundry and sweeping alone when a 30-minute rest stretched to 2 hours.",
            party_b_valid_points=[
                "Acknowledged Party A's effort warmly before raising the chore imbalance.",
                "Carrying both laundry and sweeping solo until lunch is tiring and unfair.",
            ],
            compromise="Enjoy kopi and kaya toast together, set a 30-minute chill timer on the kitchen counter, then knock out mop + laundry side-by-side in 25 minutes before gaming.",
            growth_tip="Use a visible timer for 'quick breaks' so neither partner has to play nagging clock-watcher.",
            shared_activity="Put on your favourite Mandopop or throwback playlist for a 20-minute speed-clean sprint, then reward yourselves with iced teh peng.",
            kaya_signoff="Kopi peng settled, chores sorted—steady pom pi pi, court adjourned!",
            scorecard=scorecard,
            evidence_findings=[],
            party_a_claims=[
                ExtractedClaim(claim="Buys Saturday kopi and kaya toast early every week", evidence_status="unverified"),
                ExtractedClaim(claim="Acknowledged 2-hour gaming slip and proposed a timer + chore split", evidence_status="unverified"),
            ],
            party_b_claims=[
                ExtractedClaim(claim="Completed laundry and sweeping alone while Party A gamed for 2 hours", evidence_status="unverified"),
            ],
            fairness_audit=audit,
        )

    if case_id == "divergence-demo":
        p1 = RubricPassOutput(
            party_a=AxisScores(evidence_accuracy=8.0, prior_commitment=8.0, practicality_impact=8.0, constructiveness=8.0),
            party_b=AxisScores(evidence_accuracy=4.0, prior_commitment=4.0, practicality_impact=4.0, constructiveness=4.0),
            rationale="Pass 1 (Party A → Party B) leaned heavily toward the first-presented framing.",
        )
        p2 = RubricPassOutput(
            party_a=AxisScores(evidence_accuracy=4.5, prior_commitment=4.5, practicality_impact=4.5, constructiveness=4.5),
            party_b=AxisScores(evidence_accuracy=7.5, prior_commitment=7.5, practicality_impact=7.5, constructiveness=7.5),
            rationale="Pass 2 (Party B → Party A) flipped significantly under swapped order, exceeding the 15% divergence threshold.",
        )
        tb = RubricPassOutput(
            party_a=AxisScores(evidence_accuracy=6.0, prior_commitment=6.5, practicality_impact=6.0, constructiveness=6.5),
            party_b=AxisScores(evidence_accuracy=6.5, prior_commitment=6.0, practicality_impact=6.5, constructiveness=6.5),
            rationale="Neutral side-by-side tie-breaker confirms both sides hold balanced, reasonable points with no runaway winner.",
        )
        a_pct, b_pct, scorecard, audit = aggregate_dual_passes(
            pass_1=p1,
            pass_2=p2,
            dispute_type="mixed",
            anonymization_notes="Names stripped to Party A / Party B. Order-sensitivity >15% detected; neutral side-by-side tie-breaker invoked.",
            tie_breaker=tb,
        )
        return VerdictResponse(
            party_a_pct=a_pct,
            party_b_pct=b_pct,
            detected_language="English",
            dispute_type="mixed",
            topic_summary="High-order-sensitivity showcase case demonstrating Judge Kaya's >15% divergence safeguard and neutral tie-breaker.",
            headline="Safeguard activated: neutral tie-breaker caught a 29% order swing!",
            party_a_restatement="Party A raised a clear practical concern and stayed open to meeting in the middle.",
            party_a_valid_points=[
                "Communicated expectations directly and constructively.",
                "Proposed a concrete schedule adjustment.",
            ],
            party_b_restatement="Party B highlighted an equally valid competing constraint and asked for shared flexibility.",
            party_b_valid_points=[
                "Flagged real-world impact on shared time and energy.",
                "Stayed willing to test a compromise.",
            ],
            compromise="Because both passes swung by more than 15% depending on who spoke first, Judge Kaya ran a neutral side-by-side tie-breaker and recommends a 50/50 alternating turn for the next two weeks.",
            growth_tip="When a disagreement feels genuinely dead-even, alternate who gets first pick instead of trying to prove one side 'more right'.",
            shared_activity="Flip a coin for tonight's snack run and toast to catching bias before it catches you.",
            kaya_signoff="Order bias caught red-handed! Fairness safeguard working as designed.",
            scorecard=scorecard,
            evidence_findings=[],
            party_a_claims=[
                ExtractedClaim(claim="Presented a practical schedule proposal", evidence_status="unverified"),
            ],
            party_b_claims=[
                ExtractedClaim(claim="Highlighted shared workload impact and requested flexibility", evidence_status="unverified"),
            ],
            fairness_audit=audit,
        )

    if case_id == "generic":
        turns_a = sum(1 for t in (request.turns if request else []) if t.speaker == "party_a")
        turns_b = sum(1 for t in (request.turns if request else []) if t.speaker == "party_b")
        total_turns = turns_a + turns_b
        ev_list: list[EvidenceInput] = list(request.evidence) if request else []
        ev_count = len(ev_list) if request else evidence_count

        p1 = RubricPassOutput(
            party_a=AxisScores(evidence_accuracy=6.5, prior_commitment=6.5, practicality_impact=6.5, constructiveness=7.0),
            party_b=AxisScores(evidence_accuracy=6.5, prior_commitment=6.0, practicality_impact=7.0, constructiveness=7.0),
            rationale="Both sides communicated clear needs with balanced practical impact and constructive tone.",
        )
        p2 = RubricPassOutput(
            party_a=AxisScores(evidence_accuracy=6.5, prior_commitment=6.5, practicality_impact=6.5, constructiveness=7.0),
            party_b=AxisScores(evidence_accuracy=6.5, prior_commitment=6.5, practicality_impact=6.5, constructiveness=7.0),
            rationale="Consistent under swapped presentation order: nearly dead-even merits on both sides.",
        )
        a_pct, b_pct, scorecard, audit = aggregate_dual_passes(
            pass_1=p1,
            pass_2=p2,
            dispute_type="mixed",
            anonymization_notes=(
                f"All names stripped to Party A / Party B prior to dual-order scoring "
                f"({total_turns or 2} turn(s), {ev_count} exhibit(s) reviewed)."
            ),
        )
        owner_labels = {
            "party_a": "Party A's phone",
            "party_b": "Party B's phone",
            "neutral": "Neutral exhibit",
        }
        findings: list[EvidenceFinding] = []
        if ev_list:
            for idx, ev in enumerate(ev_list):
                owner_text = owner_labels.get(ev.owner, "Neutral exhibit")
                cap = ev.caption.strip() if ev.caption and ev.caption.strip() else ""
                cap_snippet = f" — caption: '{cap[:80]}'" if cap else ""
                findings.append(
                    EvidenceFinding(
                        evidence_index=idx,
                        summary=f"Exhibit #{idx} ({owner_text}{cap_snippet}) reviewed in offline showcase mode for factual context.",
                        supports="both",
                    )
                )
        else:
            for idx in range(ev_count):
                findings.append(
                    EvidenceFinding(
                        evidence_index=idx,
                        summary=f"Submitted exhibit #{idx} reviewed in offline showcase mode for factual context.",
                        supports="both",
                    )
                )

        party_a_claims = [
            ExtractedClaim(
                claim=(
                    f"Shared {turns_a or 1} statement(s) outlining Party A's core perspective and practical need"
                ),
                evidence_status="verified" if ev_count > 0 else "unverified",
            )
        ]
        party_b_claims = [
            ExtractedClaim(
                claim=(
                    f"Shared {turns_b or 1} statement(s) outlining Party B's competing priority and practical constraint"
                ),
                evidence_status="verified" if ev_count > 0 else "unverified",
            )
        ]
        if ev_count > 0:
            exhibit_claim = ExtractedClaim(
                claim=f"Referenced {ev_count} uploaded exhibit(s) for shared timeline context",
                evidence_status="verified",
            )
            party_a_claims.append(exhibit_claim)
            party_b_claims.append(exhibit_claim)

        return VerdictResponse(
            party_a_pct=a_pct,
            party_b_pct=b_pct,
            detected_language="English",
            dispute_type="mixed",
            topic_summary=(
                f"Custom couple mediation case ({total_turns or 2} turns: {turns_a or 1} from Party A, "
                f"{turns_b or 1} from Party B) evaluated with {ev_count} uploaded exhibit(s) in offline showcase mode."
            ),
            headline="Dead-heat diplomacy: both sides brought fair points to the bench!",
            party_a_restatement="Party A shared their perspective clearly and flagged what matters most to them in this situation.",
            party_a_valid_points=[
                "Articulated a concrete personal need clearly.",
                "Participated in good-faith mediation to find common ground.",
            ],
            party_b_restatement="Party B articulated an equally reasonable competing priority and practical constraint.",
            party_b_valid_points=[
                "Raised a legitimate real-world impact worth factoring in.",
                "Showed openness to talking through a shared solution.",
            ],
            compromise="Test a 1-week middle-ground agreement that gives each partner their top non-negotiable, then do a 2-minute check-in on Sunday.",
            growth_tip="Lead with 'here is what I need' rather than 'here is what you did wrong'—it cuts defensiveness in half.",
            shared_activity="Grab your favourite drink together for 15 minutes with phones face-down.",
            kaya_signoff="Both sides heard, scales balanced—court adjourned with warm kaya toast!",
            scorecard=scorecard,
            evidence_findings=findings,
            party_a_claims=party_a_claims,
            party_b_claims=party_b_claims,
            fairness_audit=audit,
        )

    # Default: "aircon-war"
    p1 = RubricPassOutput(
        party_a=AxisScores(evidence_accuracy=5.5, prior_commitment=6.0, practicality_impact=6.0, constructiveness=6.5),
        party_b=AxisScores(evidence_accuracy=7.0, prior_commitment=6.5, practicality_impact=8.0, constructiveness=7.0),
        rationale="Party B's comfort + utility cost impact is slightly stronger while Party A showed openness to compromise.",
    )
    p2 = RubricPassOutput(
        party_a=AxisScores(evidence_accuracy=5.5, prior_commitment=6.0, practicality_impact=6.5, constructiveness=6.5),
        party_b=AxisScores(evidence_accuracy=6.5, prior_commitment=6.5, practicality_impact=7.5, constructiveness=7.0),
        rationale="Consistent under swapped order: Party B edges ahead on practical impact and health comfort.",
    )
    a_pct, b_pct, scorecard, audit = aggregate_dual_passes(
        pass_1=p1,
        pass_2=p2,
        dispute_type="preference",
        anonymization_notes="All names stripped to Party A / Party B prior to swapped-order scoring.",
    )
    return VerdictResponse(
        party_a_pct=a_pct,
        party_b_pct=b_pct,
        detected_language="English",
        dispute_type="preference",
        topic_summary="Bedroom aircon temperature disagreement between Party A (22°C) and Party B (26°C).",
        headline="Case closed: 24.5°C + fan mode saves both sleep and the electricity bill!",
        party_a_restatement="Party A works long shifts and genuinely struggles to fall asleep when the room feels warm and stuffy.",
        party_a_valid_points=[
            "Quality sleep after long work shifts is a real physical need.",
            "Showed willingness to admit 22°C might be too chilly.",
        ],
        party_b_restatement="Party B gets physically uncomfortable and congested at 22°C and is rightfully watching the household utility bill.",
        party_b_valid_points=[
            "Waking up with a blocked nose affects daily comfort and health.",
            "A $40/month electricity spike is a concrete shared household impact.",
        ],
        compromise="Set the aircon to 24.5°C on sleep timer for 2 hours, pair it with a quiet circulating fan angled toward Party A's side, and keep a cozy throw blanket on Party B's side.",
        growth_tip="Next time a comfort clash pops up, test a 3-night middle-ground experiment instead of defending the two extremes.",
        shared_activity="Walk out together for iced teh tarik or kaya toast and let the loser of rock-paper-scissors pick tonight's playlist.",
        kaya_signoff="Stay cool—just not 22-degrees-arctic cool! Court adjourned with butter and kaya.",
        scorecard=scorecard,
        evidence_findings=[],
        party_a_claims=[ExtractedClaim(claim="Needs a cooler room to sleep after long shifts", evidence_status="unverified")],
        party_b_claims=[ExtractedClaim(claim="22°C causes nasal congestion and raised utility bill by $40", evidence_status="unverified")],
        fairness_audit=audit,
    )


_DINNER_RE = re.compile(
    r"\b(ramen|reservation|restaurant|booked|booking|dinner|wednesday night chat)\b",
    re.IGNORECASE,
)
_SINGLISH_RE = re.compile(
    r"\b(chores|dishes|sink|kopi|aiyo|lah|lor|leh|wah|mopping)\b",
    re.IGNORECASE,
)
_SINGLISH_CJK_CUES = ("洗碗", "家务", "明天", "早餐", "我")
_AIRCON_RE = re.compile(
    r"\b(aircon|ac|temperature|degrees|22|23|26|blanket|freezing|freezer|thermostat)\b",
    re.IGNORECASE,
)


def _select_mock_case_id(request: VerdictRequest) -> str:
    text_parts = [t.text.strip().lower() for t in request.turns if t.text is not None and t.text.strip()]
    caption_parts = [ev.caption.strip().lower() for ev in request.evidence if ev.caption is not None and ev.caption.strip()]
    haystack = " ".join(text_parts + caption_parts)

    if _DINNER_RE.search(haystack):
        return "dinner-booking"
    if _SINGLISH_RE.search(haystack) or any(cue in haystack for cue in _SINGLISH_CJK_CUES):
        return "singlish-chores"
    if _AIRCON_RE.search(haystack):
        return "aircon-war"
    return "generic"


@app.get("/api/health")
async def health() -> dict[str, str | bool]:
    return {
        "status": "ok",
        "service": "judge-kaya",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY")),
        "main_model": os.getenv("KAYA_MAIN_MODEL", "gemini-4-hydrogen"),
        "pulse_model": os.getenv("KAYA_PULSE_MODEL", "gemini-3.5-flash-lite"),
    }


@app.get("/api/demo-cases")
async def get_demo_cases() -> dict[str, list[dict]]:
    return {"cases": DEMO_CASES}


@app.post("/api/transcribe", response_model=TranscribeResponse)
async def transcribe(request: TranscribeRequest) -> TranscribeResponse:
    try:
        return await transcribe_audio(request)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Transcription error: {exc}") from exc


@app.post("/api/clarify", response_model=ClarifyResponse)
async def clarify(request: ClarifyRequest) -> ClarifyResponse:
    try:
        return await evaluate_clarify(request)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Cross-examination error: {exc}") from exc


@app.post("/api/pulse", response_model=PulseResponse)
async def pulse(request: PulseRequest) -> PulseResponse:
    try:
        return await evaluate_pulse(request)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Live pulse error: {exc}") from exc


@app.post("/api/verdict", response_model=VerdictResponse)
async def verdict(request: VerdictRequest) -> VerdictResponse:
    _validate_verdict_turns(request.turns)

    try:
        return await run_full_verdict(request)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Verdict pipeline error: {exc}") from exc


@app.get("/api/mock-verdict", response_model=VerdictResponse)
async def mock_verdict(
    case_id: str = Query(default="aircon-war", description="Showcase scenario ID: aircon-war, dinner-booking, singlish-chores, or divergence-demo."),
) -> VerdictResponse:
    """Scenario-aware showcase verdict using the real deterministic Python scorer (used when GEMINI_API_KEY is unset locally)."""
    return _build_mock_verdict(case_id=case_id)


@app.post("/api/mock-verdict", response_model=VerdictResponse)
async def post_mock_verdict(request: VerdictRequest) -> VerdictResponse:
    """Validate turns and return a scenario-matched showcase verdict computed via aggregate_dual_passes."""
    _validate_verdict_turns(request.turns)
    case_id = _select_mock_case_id(request)
    return _build_mock_verdict(case_id=case_id, evidence_count=len(request.evidence), request=request)


# Serve generated demo avatars & TTS audio clips at /demo-assets
DEMO_ASSETS_DIR = Path(__file__).resolve().parent / "static"
if DEMO_ASSETS_DIR.is_dir():
    app.mount("/demo-assets", StaticFiles(directory=str(DEMO_ASSETS_DIR)), name="demo-assets")

# Serve Next.js static export in single-URL Cloud Run deployment when present,
# or the lightweight interactive preview locally when Node hasn't built frontend/out yet.
STATIC_DIR = Path(__file__).resolve().parents[2] / "frontend" / "out"
PREVIEW_HTML = Path(__file__).resolve().parent / "preview.html"
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="frontend")
elif PREVIEW_HTML.is_file():
    @app.get("/")
    async def local_preview() -> FileResponse:
        return FileResponse(str(PREVIEW_HTML))
