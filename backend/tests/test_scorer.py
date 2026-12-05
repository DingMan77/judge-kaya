from app.schemas import AxisScores, RubricPassOutput
from app.scorer import (
    DIVERGENCE_THRESHOLD_PCT,
    DISPUTE_WEIGHTS,
    aggregate_dual_passes,
    compute_weighted_score,
    needs_tie_breaker,
    scores_to_split,
    summarize_pass,
)


def _uniform_scores(val: float) -> AxisScores:
    return AxisScores(
        evidence_accuracy=val,
        prior_commitment=val,
        practicality_impact=val,
        constructiveness=val,
    )


def test_dispute_weights_sum_to_one() -> None:
    for dispute_type, weights in DISPUTE_WEIGHTS.items():
        assert round(sum(weights.values()), 6) == 1.0, f"Weights for {dispute_type} must sum to 1.0"


def test_exact_dispute_weights_match_spec() -> None:
    assert DISPUTE_WEIGHTS["factual"] == {
        "evidence_accuracy": 0.35,
        "prior_commitment": 0.35,
        "practicality_impact": 0.15,
        "constructiveness": 0.15,
    }
    assert DISPUTE_WEIGHTS["preference"] == {
        "evidence_accuracy": 0.10,
        "prior_commitment": 0.20,
        "practicality_impact": 0.45,
        "constructiveness": 0.25,
    }
    assert DISPUTE_WEIGHTS["mixed"] == {
        "evidence_accuracy": 0.25,
        "prior_commitment": 0.25,
        "practicality_impact": 0.25,
        "constructiveness": 0.25,
    }


def test_factual_weights_prioritize_evidence_and_commitment() -> None:
    strong_evidence = AxisScores(
        evidence_accuracy=9.0,
        prior_commitment=8.0,
        practicality_impact=5.0,
        constructiveness=5.0,
    )
    strong_preference = AxisScores(
        evidence_accuracy=4.0,
        prior_commitment=4.0,
        practicality_impact=9.0,
        constructiveness=9.0,
    )
    assert compute_weighted_score(strong_evidence, DISPUTE_WEIGHTS["factual"]) > compute_weighted_score(
        strong_preference, DISPUTE_WEIGHTS["factual"]
    )
    assert compute_weighted_score(strong_preference, DISPUTE_WEIGHTS["preference"]) > compute_weighted_score(
        strong_evidence, DISPUTE_WEIGHTS["preference"]
    )


def test_scores_to_split_clamping_and_zero_total() -> None:
    assert scores_to_split(0.0, 0.0) == (50, 50)
    assert scores_to_split(10.0, 0.0) == (90, 10)
    assert scores_to_split(0.0, 10.0) == (10, 90)
    a_pct, b_pct = scores_to_split(6.0, 4.0)
    assert (a_pct, b_pct) == (60, 40)
    assert a_pct + b_pct == 100
    assert 10 <= a_pct <= 90


def test_summarize_pass_preserves_per_pass_axis_scores() -> None:
    rubric_pass = RubricPassOutput(
        party_a=AxisScores(evidence_accuracy=8.0, prior_commitment=7.0, practicality_impact=6.0, constructiveness=7.5),
        party_b=AxisScores(evidence_accuracy=5.0, prior_commitment=6.0, practicality_impact=7.0, constructiveness=6.5),
        rationale="Clear factual advantage for Party A.",
    )
    summary = summarize_pass("Party A → Party B", rubric_pass, DISPUTE_WEIGHTS["factual"])
    assert summary.order == "Party A → Party B"
    assert summary.party_a_pct + summary.party_b_pct == 100
    assert summary.party_a_scores == rubric_pass.party_a
    assert summary.party_b_scores == rubric_pass.party_b


def test_dual_order_aggregation_averages_passes_and_computes_delta() -> None:
    pass_1 = RubricPassOutput(
        party_a=AxisScores(evidence_accuracy=8.0, prior_commitment=7.5, practicality_impact=6.5, constructiveness=7.0),
        party_b=AxisScores(evidence_accuracy=4.0, prior_commitment=5.0, practicality_impact=6.0, constructiveness=6.0),
        rationale="Pass 1 rationale",
    )
    pass_2 = RubricPassOutput(
        party_a=AxisScores(evidence_accuracy=7.5, prior_commitment=7.5, practicality_impact=6.0, constructiveness=7.0),
        party_b=AxisScores(evidence_accuracy=4.5, prior_commitment=5.0, practicality_impact=6.5, constructiveness=6.0),
        rationale="Pass 2 rationale",
    )

    assert not needs_tie_breaker(pass_1, pass_2, "factual")
    a_pct, b_pct, scorecard, audit = aggregate_dual_passes(
        pass_1=pass_1,
        pass_2=pass_2,
        dispute_type="factual",
        anonymization_notes="Names stripped to Party A / Party B.",
    )
    assert a_pct + b_pct == 100
    assert a_pct > b_pct
    assert len(scorecard) == 4
    assert audit.anonymized is True
    assert audit.divergence_triggered is False
    assert audit.order_bias_delta <= 15
    assert audit.divergence_threshold_pct == DIVERGENCE_THRESHOLD_PCT == 15
    assert audit.weights_used == DISPUTE_WEIGHTS["factual"]
    assert audit.pass_1.party_a_scores == pass_1.party_a
    assert audit.pass_1.party_b_scores == pass_1.party_b
    assert audit.pass_2.party_a_scores == pass_2.party_a
    assert audit.pass_2.party_b_scores == pass_2.party_b


def test_boundary_order_bias_delta_15_does_not_trigger_divergence() -> None:
    # Pass 1: 58 / 42, Pass 2: 43 / 57 => exact order_bias_delta == 15
    pass_1 = RubricPassOutput(
        party_a=_uniform_scores(5.8),
        party_b=_uniform_scores(4.2),
        rationale="Pass 1 slightly favors Party A",
    )
    pass_2 = RubricPassOutput(
        party_a=_uniform_scores(4.3),
        party_b=_uniform_scores(5.7),
        rationale="Pass 2 slightly favors Party B",
    )

    assert needs_tie_breaker(pass_1, pass_2, "mixed") is False
    a_pct, b_pct, _, audit = aggregate_dual_passes(
        pass_1=pass_1,
        pass_2=pass_2,
        dispute_type="mixed",
        anonymization_notes="Names stripped.",
    )
    assert audit.order_bias_delta == 15
    assert audit.divergence_triggered is False
    assert audit.tie_breaker is None
    assert audit.consistency_label == "Moderate Consistency (Debiased)"
    assert a_pct + b_pct == 100


def test_boundary_order_bias_delta_16_triggers_divergence_draw_fallback() -> None:
    # Pass 1: 58 / 42, Pass 2: 42 / 58 => exact order_bias_delta == 16
    pass_1 = RubricPassOutput(
        party_a=_uniform_scores(5.8),
        party_b=_uniform_scores(4.2),
        rationale="Pass 1 favors Party A",
    )
    pass_2 = RubricPassOutput(
        party_a=_uniform_scores(4.2),
        party_b=_uniform_scores(5.8),
        rationale="Pass 2 favors Party B",
    )

    assert needs_tie_breaker(pass_1, pass_2, "mixed") is True
    a_pct, b_pct, _, audit = aggregate_dual_passes(
        pass_1=pass_1,
        pass_2=pass_2,
        dispute_type="mixed",
        anonymization_notes="Names stripped.",
        tie_breaker=None,
    )
    assert audit.order_bias_delta == 16
    assert audit.divergence_triggered is True
    assert audit.tie_breaker is None
    assert audit.consistency_label == "Too Close to Call (50–50 Draw)"
    assert (a_pct, b_pct) == (50, 50)


def test_divergence_over_15_triggers_draw_without_tie_breaker() -> None:
    pass_1 = RubricPassOutput(
        party_a=AxisScores(evidence_accuracy=9.0, prior_commitment=9.0, practicality_impact=9.0, constructiveness=9.0),
        party_b=AxisScores(evidence_accuracy=3.0, prior_commitment=3.0, practicality_impact=3.0, constructiveness=3.0),
        rationale="Order bias favoring A",
    )
    pass_2 = RubricPassOutput(
        party_a=AxisScores(evidence_accuracy=3.0, prior_commitment=3.0, practicality_impact=3.0, constructiveness=3.0),
        party_b=AxisScores(evidence_accuracy=9.0, prior_commitment=9.0, practicality_impact=9.0, constructiveness=9.0),
        rationale="Order bias favoring B",
    )

    assert needs_tie_breaker(pass_1, pass_2, "mixed")
    a_pct, b_pct, _, audit = aggregate_dual_passes(
        pass_1=pass_1,
        pass_2=pass_2,
        dispute_type="mixed",
        anonymization_notes="Names stripped.",
    )
    assert audit.divergence_triggered is True
    assert audit.order_bias_delta > 15
    assert (a_pct, b_pct) == (50, 50)


def test_divergence_over_15_resolved_with_tie_breaker() -> None:
    pass_1 = RubricPassOutput(
        party_a=_uniform_scores(5.8),
        party_b=_uniform_scores(4.2),
        rationale="Pass 1 favors A",
    )
    pass_2 = RubricPassOutput(
        party_a=_uniform_scores(4.2),
        party_b=_uniform_scores(5.8),
        rationale="Pass 2 favors B",
    )
    tie_breaker = RubricPassOutput(
        party_a=_uniform_scores(8.0),
        party_b=_uniform_scores(2.0),
        rationale="Neutral side-by-side tie-breaker favors Party A",
    )

    assert needs_tie_breaker(pass_1, pass_2, "mixed") is True
    a_pct, b_pct, scorecard, audit = aggregate_dual_passes(
        pass_1=pass_1,
        pass_2=pass_2,
        dispute_type="mixed",
        anonymization_notes="Names stripped.",
        tie_breaker=tie_breaker,
    )
    assert audit.order_bias_delta == 16
    assert audit.divergence_triggered is True
    assert audit.tie_breaker is not None
    assert audit.tie_breaker.party_a_scores == tie_breaker.party_a
    assert audit.tie_breaker.party_b_scores == tie_breaker.party_b
    assert audit.consistency_label == "Tie-Breaker Resolved"
    assert a_pct + b_pct == 100
    assert a_pct == 60 and b_pct == 40
    assert len(scorecard) == 4
