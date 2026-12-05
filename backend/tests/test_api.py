from __future__ import annotations

import base64
from typing import Any
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.schemas import (
    AxisScores,
    EvidenceFinding,
    ExtractedClaim,
    NeutralizedCase,
    PulseModelOutput,
    RubricPassOutput,
    WarmVerdictSynthesis,
)

client = TestClient(app)

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
TINY_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)
FAKE_AUDIO_B64 = base64.b64encode(b"fake-webm-audio-bytes").decode("ascii")


def _sample_neutralized_case(dispute_type: str = "factual") -> NeutralizedCase:
    return NeutralizedCase(
        detected_language="English",
        dispute_type=dispute_type,  # type: ignore[arg-type]
        topic_summary="Disagreement over who agreed to book the Friday ramen table.",
        party_a_claims=[
            ExtractedClaim(claim="Thought Party B offered to book dinner.", evidence_status="contradicted"),
        ],
        party_b_claims=[
            ExtractedClaim(claim="Asked Party A to confirm the booking in chat.", evidence_status="verified"),
        ],
        evidence_findings=[
            EvidenceFinding(
                evidence_index=0,
                summary="Chat screenshot from Party B's phone shows Party A agreeing to book.",
                supports="party_b",
            )
        ],
        anonymization_notes="All real names stripped to Party A and Party B.",
    )


def _sample_synthesis() -> WarmVerdictSynthesis:
    return WarmVerdictSynthesis(
        headline="Case closed: receipts don't lie, but ramen heals all!",
        party_a_restatement="Party A had a hectic week and genuinely misremembered who clicked reserve.",
        party_a_valid_points=["Owned up quickly once the chat was reviewed."],
        party_b_restatement="Party B clearly asked in chat and relied on the confirmation.",
        party_b_valid_points=["Screenshot confirms the prior agreement clearly."],
        compromise="Party A books the backup izakaya tonight and covers the gyoza starter.",
        growth_tip="Drop a quick calendar invite whenever someone says 'I'll book it'.",
        shared_activity="Rate the ramen broth together on a 10-point scorecard.",
        kaya_signoff="Order in the court—and extra chashu on the side!",
    )


def test_health_endpoint() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "judge-kaya"
    assert isinstance(body["gemini_configured"], bool)
    assert body["main_model"]
    assert body["pulse_model"]


def test_demo_cases_contract_and_png_exhibit() -> None:
    resp = client.get("/api/demo-cases")
    assert resp.status_code == 200
    cases = resp.json()["cases"]
    assert len(cases) == 3

    by_id = {c["id"]: c for c in cases}
    assert set(by_id.keys()) == {"aircon-war", "dinner-booking", "singlish-chores"}

    for c in cases:
        assert c["title"]
        assert c["badge"]
        assert c["dispute_type"] in {"factual", "preference", "mixed"}
        assert c["language"]
        assert c["partner_a_name"] and c["partner_b_name"]
        assert len(c["turns"]) >= 2
        assert isinstance(c["evidence"], list)

    dinner = by_id["dinner-booking"]
    assert dinner["dispute_type"] == "factual"
    assert len(dinner["evidence"]) >= 1
    ev = dinner["evidence"][0]
    assert ev["owner"] == "party_b"
    assert ev["mime_type"] == "image/png"
    raw_bytes = base64.b64decode(ev["image_base64"])
    assert raw_bytes.startswith(PNG_MAGIC), "dinner-booking evidence must be a valid PNG"

    singlish = by_id["singlish-chores"]
    assert singlish["dispute_type"] == "mixed"
    assert "singlish" in singlish["language"].lower() or "mandarin" in singlish["language"].lower()


def test_pulse_empty_returns_neutral_without_gemini() -> None:
    resp = client.post("/api/pulse", json={"turns": [], "evidence": []})
    assert resp.status_code == 200
    body = resp.json()
    assert body["party_a_pct"] == 50
    assert body["party_b_pct"] == 50
    assert body["mood"] == "listening"


def test_pulse_multimodal_pipeline_with_mocked_gemini() -> None:
    captured_calls: list[dict[str, Any]] = []

    async def fake_call_structured(**kwargs: Any) -> Any:
        captured_calls.append(kwargs)
        assert kwargs["schema_model"] is PulseModelOutput
        return PulseModelOutput(
            party_a_pct=42,
            reaction="Ooh, that chat receipt definitely shifts the scale!",
            mood="surprised",
        )

    payload = {
        "turns": [
            {"speaker": "party_a", "text": "I thought you booked it!", "duration_seconds": 6.0},
            {
                "speaker": "party_b",
                "audio_base64": f"data:audio/webm;base64,{FAKE_AUDIO_B64}",
                "audio_mime_type": "audio/webm",
                "duration_seconds": 9.5,
            },
        ],
        "evidence": [
            {
                "image_base64": f"data:image/png;base64,{TINY_PNG_B64}",
                "mime_type": "image/png",
                "owner": "party_b",
                "caption": "Wednesday chat screenshot",
            }
        ],
    }

    with patch("app.gemini_service._call_structured", side_effect=fake_call_structured):
        resp = client.post("/api/pulse", json=payload)

    assert resp.status_code == 200
    body = resp.json()
    assert body["party_a_pct"] == 42
    assert body["party_b_pct"] == 58
    assert body["mood"] == "surprised"

    assert len(captured_calls) == 1
    inputs = captured_calls[0]["inputs"]
    audio_parts = [p for p in inputs if p.get("type") == "audio"]
    image_parts = [p for p in inputs if p.get("type") == "image"]
    text_blob = "\n".join(p.get("text", "") for p in inputs if p.get("type") == "text")
    assert len(audio_parts) == 1
    assert audio_parts[0]["data"] == FAKE_AUDIO_B64
    assert len(image_parts) == 1
    assert image_parts[0]["data"] == TINY_PNG_B64
    assert "Party B's phone" in text_blob


def test_pulse_returns_503_when_gemini_unconfigured(monkeypatch: Any) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    resp = client.post(
        "/api/pulse",
        json={"turns": [{"speaker": "party_a", "text": "Aircon should be 22C."}], "evidence": []},
    )
    assert resp.status_code == 503


def test_verdict_validation_rejects_missing_or_whitespace_party() -> None:
    # Missing Party B
    r1 = client.post(
        "/api/verdict",
        json={"turns": [{"speaker": "party_a", "text": "Only Party A spoke."}], "evidence": []},
    )
    assert r1.status_code == 400

    # Party B has only whitespace text and no audio
    r2 = client.post(
        "/api/verdict",
        json={
            "turns": [
                {"speaker": "party_a", "text": "I want 22C."},
                {"speaker": "party_b", "text": "   \n\t  "},
            ],
            "evidence": [],
        },
    )
    assert r2.status_code == 400


def test_verdict_returns_503_when_gemini_unconfigured(monkeypatch: Any) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    resp = client.post(
        "/api/verdict",
        json={
            "turns": [
                {"speaker": "party_a", "text": "I want 22C."},
                {"speaker": "party_b", "text": "26C is much better."},
            ],
            "evidence": [],
        },
    )
    assert resp.status_code == 503


def test_verdict_full_pipeline_swapped_order_and_multimodal() -> None:
    stage_calls: list[dict[str, Any]] = []

    async def fake_call_structured(**kwargs: Any) -> Any:
        stage_calls.append(kwargs)
        schema = kwargs["schema_model"]
        if schema is NeutralizedCase:
            return _sample_neutralized_case("factual")
        if schema is RubricPassOutput:
            prompt = str(kwargs["inputs"])
            if "First Speaker — Party A" in prompt:
                return RubricPassOutput(
                    party_a=AxisScores(evidence_accuracy=4.0, prior_commitment=4.0, practicality_impact=6.0, constructiveness=7.0),
                    party_b=AxisScores(evidence_accuracy=8.5, prior_commitment=8.0, practicality_impact=7.0, constructiveness=7.5),
                    rationale="Pass 1 favors Party B on verified screenshot.",
                )
            return RubricPassOutput(
                party_a=AxisScores(evidence_accuracy=4.5, prior_commitment=4.0, practicality_impact=6.0, constructiveness=7.0),
                party_b=AxisScores(evidence_accuracy=8.0, prior_commitment=8.0, practicality_impact=7.0, constructiveness=7.5),
                rationale="Pass 2 consistent under swapped order.",
            )
        if schema is WarmVerdictSynthesis:
            return _sample_synthesis()
        raise AssertionError(f"Unexpected schema: {schema}")

    payload = {
        "turns": [
            {"speaker": "party_a", "audio_base64": FAKE_AUDIO_B64, "audio_mime_type": "audio/webm", "duration_seconds": 8.0},
            {"speaker": "party_b", "text": "I have the Wednesday chat screenshot!", "duration_seconds": 5.0},
        ],
        "evidence": [
            {"image_base64": TINY_PNG_B64, "mime_type": "image/png", "owner": "party_b", "caption": "Chat receipt"}
        ],
    }

    with patch("app.gemini_service._call_structured", side_effect=fake_call_structured):
        resp = client.post("/api/verdict", json=payload)

    assert resp.status_code == 200
    body = resp.json()
    assert body["party_a_pct"] + body["party_b_pct"] == 100
    assert body["party_b_pct"] > body["party_a_pct"]
    assert len(body["scorecard"]) == 4

    audit = body["fairness_audit"]
    assert audit["anonymized"] is True
    assert audit["divergence_triggered"] is False
    assert audit["tie_breaker"] is None
    assert audit["divergence_threshold_pct"] == 15
    assert round(sum(audit["weights_used"].values()), 6) == 1.0
    assert audit["pass_1"]["party_a_scores"] is not None
    assert audit["pass_2"]["party_b_scores"] is not None

    # Verify Stage 1 received multimodal audio + image parts
    s1_calls = [c for c in stage_calls if c["schema_model"] is NeutralizedCase]
    assert len(s1_calls) == 1
    s1_inputs = s1_calls[0]["inputs"]
    assert any(p.get("type") == "audio" and p.get("data") == FAKE_AUDIO_B64 for p in s1_inputs)
    assert any(p.get("type") == "image" and p.get("data") == TINY_PNG_B64 for p in s1_inputs)

    # Verify Stage 2 ran swapped-order passes at temperature=0.0
    s2_calls = [c for c in stage_calls if c["schema_model"] is RubricPassOutput]
    assert len(s2_calls) == 2
    assert all(c["temperature"] == 0.0 for c in s2_calls)
    prompts = [str(c["inputs"]) for c in s2_calls]
    assert any("First Speaker — Party A" in p for p in prompts)
    assert any("First Speaker — Party B" in p for p in prompts)


def test_verdict_divergence_over_15_invokes_neutral_tie_breaker_pass() -> None:
    rubric_prompts: list[str] = []

    async def fake_call_structured(**kwargs: Any) -> Any:
        schema = kwargs["schema_model"]
        if schema is NeutralizedCase:
            return _sample_neutralized_case("mixed")
        if schema is RubricPassOutput:
            prompt = str(kwargs["inputs"])
            rubric_prompts.append(prompt)
            if len(rubric_prompts) == 1:
                # Pass 1 strongly favors Party A
                return RubricPassOutput(
                    party_a=AxisScores(evidence_accuracy=9.0, prior_commitment=9.0, practicality_impact=9.0, constructiveness=9.0),
                    party_b=AxisScores(evidence_accuracy=3.0, prior_commitment=3.0, practicality_impact=3.0, constructiveness=3.0),
                    rationale="Pass 1 biased toward A",
                )
            if len(rubric_prompts) == 2:
                # Pass 2 strongly favors Party B (order bias delta > 15%)
                return RubricPassOutput(
                    party_a=AxisScores(evidence_accuracy=3.0, prior_commitment=3.0, practicality_impact=3.0, constructiveness=3.0),
                    party_b=AxisScores(evidence_accuracy=9.0, prior_commitment=9.0, practicality_impact=9.0, constructiveness=9.0),
                    rationale="Pass 2 biased toward B",
                )
            # 3rd call: neutral side-by-side tie-breaker
            return RubricPassOutput(
                party_a=AxisScores(evidence_accuracy=5.0, prior_commitment=5.0, practicality_impact=5.0, constructiveness=5.0),
                party_b=AxisScores(evidence_accuracy=7.5, prior_commitment=7.5, practicality_impact=7.5, constructiveness=7.5),
                rationale="Neutral side-by-side tie-breaker favors Party B",
            )
        if schema is WarmVerdictSynthesis:
            return _sample_synthesis()
        raise AssertionError(f"Unexpected schema: {schema}")

    payload = {
        "turns": [
            {"speaker": "party_a", "text": "I did my part of the chores."},
            {"speaker": "party_b", "text": "I did the groceries and laundry."},
        ],
        "evidence": [],
    }

    with patch("app.gemini_service._call_structured", side_effect=fake_call_structured):
        resp = client.post("/api/verdict", json=payload)

    assert resp.status_code == 200
    body = resp.json()
    audit = body["fairness_audit"]
    assert len(rubric_prompts) == 3, "Expected Pass 1, Pass 2, and a 3rd tie-breaker pass"
    # Tie-breaker must be neutral side-by-side, NOT a repeat of 'First Speaker — Party A'
    assert "First Speaker — Party A" not in rubric_prompts[2]
    assert "First Speaker — Party B" not in rubric_prompts[2]

    assert audit["divergence_triggered"] is True
    assert audit["order_bias_delta"] > 15
    assert audit["tie_breaker"] is not None
    assert audit["tie_breaker"]["party_a_scores"] is not None
    assert audit["consistency_label"] == "Tie-Breaker Resolved"
    assert body["party_a_pct"] + body["party_b_pct"] == 100


def test_get_mock_verdict_scenarios_and_divergence_demo() -> None:
    # Default aircon-war
    r_default = client.get("/api/mock-verdict")
    assert r_default.status_code == 200
    d_default = r_default.json()
    assert d_default["dispute_type"] == "preference"
    assert d_default["party_a_pct"] + d_default["party_b_pct"] == 100
    assert d_default["fairness_audit"]["weights_used"]
    assert d_default["fairness_audit"]["pass_1"]["party_a_scores"] is not None

    # dinner-booking
    r_dinner = client.get("/api/mock-verdict", params={"case_id": "dinner-booking"})
    assert r_dinner.status_code == 200
    d_dinner = r_dinner.json()
    assert d_dinner["dispute_type"] == "factual"
    assert len(d_dinner["evidence_findings"]) >= 1

    # singlish-chores
    r_singlish = client.get("/api/mock-verdict", params={"case_id": "singlish-chores"})
    assert r_singlish.status_code == 200
    assert r_singlish.json()["dispute_type"] == "mixed"

    # divergence-demo
    r_div = client.get("/api/mock-verdict", params={"case_id": "divergence-demo"})
    assert r_div.status_code == 200
    d_div = r_div.json()
    audit = d_div["fairness_audit"]
    assert audit["divergence_triggered"] is True
    assert audit["order_bias_delta"] > 15
    assert audit["tie_breaker"] is not None
    assert audit["consistency_label"] == "Tie-Breaker Resolved"


def test_post_mock_verdict_validation_and_voice_only_safety() -> None:
    # Rejects whitespace-only party
    r_bad = client.post(
        "/api/mock-verdict",
        json={
            "turns": [
                {"speaker": "party_a", "text": "Hello"},
                {"speaker": "party_b", "text": "   "},
            ],
            "evidence": [],
        },
    )
    assert r_bad.status_code == 400

    # Safely handles voice-only turns where text is None
    r_voice = client.post(
        "/api/mock-verdict",
        json={
            "turns": [
                {"speaker": "party_a", "text": None, "audio_base64": FAKE_AUDIO_B64, "duration_seconds": 7.0},
                {"speaker": "party_b", "text": None, "audio_base64": FAKE_AUDIO_B64, "duration_seconds": 6.5},
            ],
            "evidence": [
                {"image_base64": TINY_PNG_B64, "mime_type": "image/png", "owner": "party_b", "caption": "Receipt"}
            ],
        },
    )
    assert r_voice.status_code == 200
    body = r_voice.json()
    assert body["party_a_pct"] + body["party_b_pct"] == 100
    assert body["fairness_audit"]["weights_used"]
    assert body["fairness_audit"]["pass_1"]["party_a_scores"] is not None


def test_post_mock_verdict_bug1_no_false_substring_misrouting() -> None:
    """Regression tests for [BUG-1]: common substrings must not misroute to curated scenarios."""
    cases = [
        (
            "Please don't lose your temper when we talk about chores.",
            "I stayed calm, I just felt unheard.",
            "aircon",
        ),
        (
            "I think the living room walls should be a warm cream color.",
            "I prefer a slightly cooler off-white paint.",
            "singlish",
        ),
        (
            "You left your notebook on the table all week.",
            "I was using it to study every evening.",
            "ramen",
        ),
    ]
    for a_text, b_text, forbidden_keyword in cases:
        resp = client.post(
            "/api/mock-verdict",
            json={
                "turns": [
                    {"speaker": "party_a", "text": a_text, "duration_seconds": 6.0},
                    {"speaker": "party_b", "text": b_text, "duration_seconds": 6.0},
                ],
                "evidence": [],
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        combined = f"{body['topic_summary']} {body['headline']} {body['detected_language']}".lower()
        assert forbidden_keyword not in combined, (
            f"Misrouted custom dispute ({a_text!r}) to scenario containing {forbidden_keyword!r}: {combined!r}"
        )
        assert body["dispute_type"] == "mixed"
        assert body["party_a_pct"] + body["party_b_pct"] == 100


def test_post_mock_verdict_custom_dispute_with_screenshot_routes_generic_with_findings() -> None:
    """Regression test for [BUG-1]: custom non-ramen dispute + screenshot routes to generic with evidence_findings."""
    resp = client.post(
        "/api/mock-verdict",
        json={
            "turns": [
                {"speaker": "party_a", "text": "You left your wet umbrella in the hallway.", "duration_seconds": 5.0},
                {"speaker": "party_b", "text": "I left it open by the door so it could dry.", "duration_seconds": 5.0},
            ],
            "evidence": [
                {
                    "image_base64": TINY_PNG_B64,
                    "mime_type": "image/png",
                    "owner": "party_b",
                    "caption": "Hallway photo from Party B's phone",
                }
            ],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    combined = f"{body['topic_summary']} {body['headline']}".lower()
    assert "ramen" not in combined and "dinner" not in combined
    assert body["dispute_type"] == "mixed"
    assert len(body["evidence_findings"]) >= 1
    assert body["evidence_findings"][0]["evidence_index"] == 0
    assert body["party_a_pct"] + body["party_b_pct"] == 100
    assert body["fairness_audit"]["weights_used"]


def test_root_serves_preview_html_with_next_gen_hooks() -> None:
    resp = client.get("/")
    assert resp.status_code == 200
    assert "text/html" in resp.headers.get("content-type", "")
    html = resp.text
    assert "Judge Kaya" in html
    assert "escapeHtml" in html
    assert "Save Verdict Card" in html
    assert "toDataURL" in html or "toBlob" in html
    assert "AudioContext" in html
    assert "Offline Showcase Mode" in html


def test_root_preview_html_cycle2_hooks() -> None:
    resp = client.get("/")
    assert resp.status_code == 200
    html = resp.text
    lower_html = html.lower()
    assert "lightbox" in lower_html, "Expected exhibit lightbox in preview.html"
    assert "Copy Summary" in html, "Expected 'Copy Summary' action in preview.html"
    assert "3/3 Exhibits Added" in html, "Expected '3/3 Exhibits Added' indicator in preview.html"
    assert any(
        tok in lower_html
        for tok in ("mood-pill", "mood-label", "moodlabel", "mood-badge", "mascot-mood", "mood_label")
    ), "Expected explicit mascot mood label pill in preview.html"
