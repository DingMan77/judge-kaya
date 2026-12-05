from __future__ import annotations

from app.schemas import (
    AxisScores,
    CriterionBreakdown,
    DisputeType,
    FairnessAudit,
    PassSummary,
    RubricPassOutput,
)

DISPUTE_WEIGHTS: dict[DisputeType, dict[str, float]] = {
    "factual": {
        "evidence_accuracy": 0.35,
        "prior_commitment": 0.35,
        "practicality_impact": 0.15,
        "constructiveness": 0.15,
    },
    "preference": {
        "evidence_accuracy": 0.10,
        "prior_commitment": 0.20,
        "practicality_impact": 0.45,
        "constructiveness": 0.25,
    },
    "mixed": {
        "evidence_accuracy": 0.25,
        "prior_commitment": 0.25,
        "practicality_impact": 0.25,
        "constructiveness": 0.25,
    },
}

CRITERION_LABELS: dict[str, str] = {
    "evidence_accuracy": "Evidence & Accuracy",
    "prior_commitment": "Prior Commitment",
    "practicality_impact": "Practicality & Impact",
    "constructiveness": "Constructiveness",
}

DIVERGENCE_THRESHOLD_PCT = 15


def compute_weighted_score(scores: AxisScores, weights: dict[str, float]) -> float:
    """Compute a deterministic weighted score on a 0-10 scale."""
    total = (
        scores.evidence_accuracy * weights["evidence_accuracy"]
        + scores.prior_commitment * weights["prior_commitment"]
        + scores.practicality_impact * weights["practicality_impact"]
        + scores.constructiveness * weights["constructiveness"]
    )
    return round(total, 2)


def scores_to_split(party_a_weighted: float, party_b_weighted: float) -> tuple[int, int]:
    """Convert two weighted rubric totals into a normalized percentage split summing to 100."""
    total = party_a_weighted + party_b_weighted
    if total <= 0.0:
        return 50, 50
    raw_a = round((party_a_weighted / total) * 100)
    # Clamp to [10, 90] to keep splits grounded in a sensible human mediation range
    clamped_a = max(10, min(90, int(raw_a)))
    return clamped_a, 100 - clamped_a


def summarize_pass(
    order: str,
    rubric_pass: RubricPassOutput,
    weights: dict[str, float],
) -> PassSummary:
    a_w = compute_weighted_score(rubric_pass.party_a, weights)
    b_w = compute_weighted_score(rubric_pass.party_b, weights)
    a_pct, b_pct = scores_to_split(a_w, b_w)
    return PassSummary(
        order=order,
        party_a_pct=a_pct,
        party_b_pct=b_pct,
        party_a_weighted=a_w,
        party_b_weighted=b_w,
        rationale=rubric_pass.rationale,
        party_a_scores=rubric_pass.party_a,
        party_b_scores=rubric_pass.party_b,
    )


def needs_tie_breaker(
    pass_1: RubricPassOutput,
    pass_2: RubricPassOutput,
    dispute_type: DisputeType,
) -> bool:
    """Return True when the two swapped-order passes diverge by more than 15 percentage points."""
    weights = DISPUTE_WEIGHTS[dispute_type]
    p1 = summarize_pass("Party A → Party B", pass_1, weights)
    p2 = summarize_pass("Party B → Party A", pass_2, weights)
    return abs(p1.party_a_pct - p2.party_a_pct) > DIVERGENCE_THRESHOLD_PCT


def aggregate_dual_passes(
    pass_1: RubricPassOutput,
    pass_2: RubricPassOutput,
    dispute_type: DisputeType,
    anonymization_notes: str,
    tie_breaker: RubricPassOutput | None = None,
) -> tuple[int, int, list[CriterionBreakdown], FairnessAudit]:
    """Deterministically average swapped-order rubric scores and produce the FairnessAudit."""
    weights = DISPUTE_WEIGHTS[dispute_type]

    p1_summary = summarize_pass("Party A → Party B", pass_1, weights)
    p2_summary = summarize_pass("Party B → Party A", pass_2, weights)
    order_bias_delta = abs(p1_summary.party_a_pct - p2_summary.party_a_pct)
    divergence_triggered = order_bias_delta > DIVERGENCE_THRESHOLD_PCT

    passes: list[RubricPassOutput] = [pass_1, pass_2]
    tb_summary: PassSummary | None = None
    if tie_breaker is not None:
        tb_summary = summarize_pass("Tie-Breaker (Neutral Side-by-Side)", tie_breaker, weights)
        passes.append(tie_breaker)

    # Average each axis across all passes
    avg_a = AxisScores(
        evidence_accuracy=round(sum(p.party_a.evidence_accuracy for p in passes) / len(passes), 1),
        prior_commitment=round(sum(p.party_a.prior_commitment for p in passes) / len(passes), 1),
        practicality_impact=round(sum(p.party_a.practicality_impact for p in passes) / len(passes), 1),
        constructiveness=round(sum(p.party_a.constructiveness for p in passes) / len(passes), 1),
    )
    avg_b = AxisScores(
        evidence_accuracy=round(sum(p.party_b.evidence_accuracy for p in passes) / len(passes), 1),
        prior_commitment=round(sum(p.party_b.prior_commitment for p in passes) / len(passes), 1),
        practicality_impact=round(sum(p.party_b.practicality_impact for p in passes) / len(passes), 1),
        constructiveness=round(sum(p.party_b.constructiveness for p in passes) / len(passes), 1),
    )

    final_a_weighted = compute_weighted_score(avg_a, weights)
    final_b_weighted = compute_weighted_score(avg_b, weights)
    final_a_pct, final_b_pct = scores_to_split(final_a_weighted, final_b_weighted)

    # If divergence > 15% and no tie-breaker was provided, fall back to a fair 50-50 draw
    if divergence_triggered and tie_breaker is None:
        final_a_pct, final_b_pct = 50, 50

    if order_bias_delta <= 4:
        consistency_label = "Rock-Solid Consistency"
    elif order_bias_delta <= 10:
        consistency_label = "High Consistency"
    elif order_bias_delta <= DIVERGENCE_THRESHOLD_PCT:
        consistency_label = "Moderate Consistency (Debiased)"
    elif tie_breaker is not None:
        consistency_label = "Tie-Breaker Resolved"
    else:
        consistency_label = "Too Close to Call (50–50 Draw)"

    scorecard = [
        CriterionBreakdown(
            key=key,
            label=CRITERION_LABELS[key],
            weight=weights[key],
            party_a_score=getattr(avg_a, key),
            party_b_score=getattr(avg_b, key),
        )
        for key in (
            "evidence_accuracy",
            "prior_commitment",
            "practicality_impact",
            "constructiveness",
        )
    ]

    audit = FairnessAudit(
        anonymized=True,
        anonymization_notes=anonymization_notes,
        dispute_type=dispute_type,
        weights_used=dict(weights),
        divergence_threshold_pct=DIVERGENCE_THRESHOLD_PCT,
        pass_1=p1_summary,
        pass_2=p2_summary,
        tie_breaker=tb_summary,
        order_bias_delta=order_bias_delta,
        divergence_triggered=divergence_triggered,
        consistency_label=consistency_label,
    )

    return final_a_pct, final_b_pct, scorecard, audit
