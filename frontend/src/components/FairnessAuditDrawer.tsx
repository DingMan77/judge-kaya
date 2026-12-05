"use client";

import { useEffect } from "react";
import { AlertTriangle, CheckCircle2, Eye, Scale, ShieldCheck, Sliders, X } from "lucide-react";
import type { AxisScores, DisputeType, ExtractedClaim, FairnessAudit } from "@/types/kaya";

interface FairnessAuditDrawerProps {
  open: boolean;
  onClose: () => void;
  audit: FairnessAudit;
  nameA: string;
  nameB: string;
  partyAClaims?: ExtractedClaim[];
  partyBClaims?: ExtractedClaim[];
}

const DEFAULT_WEIGHTS: Record<DisputeType, Record<string, number>> = {
  factual: {
    evidence_accuracy: 0.35,
    prior_commitment: 0.35,
    practicality_impact: 0.15,
    constructiveness: 0.15,
  },
  preference: {
    evidence_accuracy: 0.1,
    prior_commitment: 0.2,
    practicality_impact: 0.45,
    constructiveness: 0.25,
  },
  mixed: {
    evidence_accuracy: 0.25,
    prior_commitment: 0.25,
    practicality_impact: 0.25,
    constructiveness: 0.25,
  },
};

const WEIGHT_META: Array<{
  key: keyof AxisScores;
  short: string;
  label: string;
  color: string;
  textColor: string;
}> = [
  { key: "evidence_accuracy", short: "Evid", label: "Evidence", color: "#ffc531", textColor: "#17140d" },
  { key: "prior_commitment", short: "Comm", label: "Commitment", color: "#ff5b57", textColor: "#ffffff" },
  { key: "practicality_impact", short: "Imp", label: "Impact", color: "#6b5be6", textColor: "#ffffff" },
  { key: "constructiveness", short: "Cons", label: "Constructiveness", color: "#12b3a4", textColor: "#ffffff" },
];

const CLAIM_STATUS_STYLES: Record<ExtractedClaim["evidence_status"], string> = {
  verified: "bg-[#12b3a4] text-white",
  contradicted: "bg-[#ff5b57] text-white",
  unverified: "bg-[#ffc531] text-[#17140d]",
};

export function FairnessAuditDrawer({
  open,
  onClose,
  audit,
  nameA,
  nameB,
  partyAClaims = [],
  partyBClaims = [],
}: FairnessAuditDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const labelA = nameA.trim() || "Partner A";
  const labelB = nameB.trim() || "Partner B";
  const thresholdPct = audit.divergence_threshold_pct ?? 15;
  const weights =
    audit.weights_used && Object.keys(audit.weights_used).length > 0
      ? audit.weights_used
      : DEFAULT_WEIGHTS[audit.dispute_type] ?? DEFAULT_WEIGHTS.mixed;

  const passes = [
    { label: "Pass 1", summary: audit.pass_1, isTieBreaker: false },
    { label: "Pass 2", summary: audit.pass_2, isTieBreaker: false },
    ...(audit.tie_breaker
      ? [{ label: "Tie-Breaker", summary: audit.tie_breaker, isTieBreaker: true }]
      : []),
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fairness & Debiasing X-Ray"
      onClick={onClose}
      className="fixed inset-0 !mt-0 z-50 flex items-end sm:items-center justify-center bg-[#17140d]/65 p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="memphis-card w-full max-w-2xl rounded-[22px] max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#6b5be6] text-white border-[3px] border-[#17140d] shadow-[4px_4px_0_#17140d] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#17140d]">
                Fairness &amp; Debiasing X-Ray
              </h3>
              <p className="text-xs font-medium text-[#4a4337]">
                Anonymization + Adaptive Weights + Swapped-Order Scoring Proof
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Fairness Audit"
            className="memphis-btn-sm p-1.5 rounded-xl bg-[#f5efe2] text-[#17140d] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. Order-Bias Delta + Rubric Mode KPIs */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[#12b3a4] text-white border-[3px] border-[#17140d] shadow-[4px_4px_0_#17140d] p-3.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#f5efe2]">
              Order-Bias Delta
            </p>
            <p className="font-display text-2xl font-extrabold">
              ±{audit.order_bias_delta}%
            </p>
            <p className="text-xs font-bold">{audit.consistency_label}</p>
          </div>
          <div className="rounded-2xl bg-[#ffc531] text-[#17140d] border-[3px] border-[#17140d] shadow-[4px_4px_0_#17140d] p-3.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider">
              Rubric Mode
            </p>
            <p className="font-display text-2xl font-extrabold capitalize">
              {audit.dispute_type}
            </p>
            <p className="text-xs font-bold">Deterministic Python weights</p>
          </div>
        </div>

        {/* 2. Adaptive Weight Formula Bar */}
        <div className="rounded-2xl bg-white border-[2.5px] border-[#17140d] shadow-[4px_4px_0_#17140d] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#6b5be6]">
              <Sliders className="w-4 h-4" />
              <span>Adaptive Weight Formula</span>
            </div>
            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#f5efe2] border-2 border-[#17140d] text-[#17140d] capitalize">
              {audit.dispute_type} preset
            </span>
          </div>
          <div className="h-6 w-full rounded-full border-[2.5px] border-[#17140d] overflow-hidden flex">
            {WEIGHT_META.map((axis) => {
              const pct = Math.round((weights[axis.key] ?? 0.25) * 100);
              return (
                <div
                  key={axis.key}
                  style={{
                    width: `${pct}%`,
                    backgroundColor: axis.color,
                    color: axis.textColor,
                  }}
                  className="h-full flex items-center justify-center text-[10px] font-extrabold border-r-2 last:border-r-0 border-[#17140d] truncate px-1"
                  title={`${axis.label}: ${pct}%`}
                >
                  {pct >= 15 ? `${axis.short} ${pct}%` : `${pct}%`}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WEIGHT_META.map((axis) => {
              const pct = Math.round((weights[axis.key] ?? 0.25) * 100);
              return (
                <span
                  key={axis.key}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#f5efe2] border-2 border-[#17140d] text-[#17140d]"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-[#17140d]"
                    style={{ backgroundColor: axis.color }}
                  />
                  {axis.label}: <strong>{pct}%</strong>
                </span>
              );
            })}
          </div>
        </div>

        {/* 3. Anonymized Brief X-Ray (Raw Party A / Party B — NOT unmasked) + Unmasking Legend */}
        <div className="rounded-2xl bg-[#f5efe2] border-[2.5px] border-[#17140d] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#17140d]">
              <Eye className="w-4 h-4 text-[#6b5be6]" />
              <span>Anonymized Brief X-Ray (Raw Model Input)</span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#12b3a4] text-white border-2 border-[#17140d]">
              <CheckCircle2 className="w-3 h-3" />
              Names Stripped
            </span>
          </div>
          <p className="text-xs text-[#4a4337] leading-relaxed">{audit.anonymization_notes}</p>

          {/* Unmasking Legend */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold bg-white rounded-xl border-2 border-[#17140d] px-3 py-2 text-[#17140d]">
            <span className="text-[#6b5be6] uppercase tracking-wider">Unmasking Legend:</span>
            <span className="px-2 py-0.5 rounded-full bg-[#ff5b57] text-white border border-[#17140d]">
              Party A → {labelA}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#12b3a4] text-white border border-[#17140d]">
              Party B → {labelB}
            </span>
          </div>

          {(partyAClaims.length > 0 || partyBClaims.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-xl bg-white border-2 border-[#17140d] p-2.5 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#ff5b57]">
                  Party A Claims (Raw)
                </p>
                {partyAClaims.length === 0 ? (
                  <p className="text-xs text-[#5c5446] italic">No extracted claims recorded.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {partyAClaims.map((c, idx) => (
                      <li key={idx} className="text-xs text-[#17140d] leading-snug space-y-1">
                        <span
                          className={`inline-block text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border border-[#17140d] mr-1.5 ${
                            CLAIM_STATUS_STYLES[c.evidence_status]
                          }`}
                        >
                          {c.evidence_status}
                        </span>
                        <span>{c.claim}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl bg-white border-2 border-[#17140d] p-2.5 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#12b3a4]">
                  Party B Claims (Raw)
                </p>
                {partyBClaims.length === 0 ? (
                  <p className="text-xs text-[#5c5446] italic">No extracted claims recorded.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {partyBClaims.map((c, idx) => (
                      <li key={idx} className="text-xs text-[#17140d] leading-snug space-y-1">
                        <span
                          className={`inline-block text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border border-[#17140d] mr-1.5 ${
                            CLAIM_STATUS_STYLES[c.evidence_status]
                          }`}
                        >
                          {c.evidence_status}
                        </span>
                        <span>{c.claim}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 4. Swapped-Order Rubric Passes (+ Per-Axis Mini Scores) */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#6b5be6]">
            <Scale className="w-4 h-4" />
            <span>Swapped-Order Rubric Passes</span>
          </div>

          {passes.map(({ label, summary, isTieBreaker }, idx) => (
            <div
              key={idx}
              className={`rounded-2xl border-[2.5px] border-[#17140d] shadow-[4px_4px_0_#17140d] p-3.5 space-y-2 ${
                isTieBreaker ? "bg-[#fff8e1]" : "bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#17140d]">
                  {label}: {summary.order}
                </span>
                <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[#ffc531] border-2 border-[#17140d] text-[#17140d]">
                  {summary.party_a_pct}% - {summary.party_b_pct}%
                </span>
              </div>
              <p className="text-[11px] font-bold text-[#4a4337]">
                Weighted rubric totals: Party A ({summary.party_a_weighted}/10) vs Party B (
                {summary.party_b_weighted}/10)
              </p>

              {/* Per-Axis Mini Scores when present */}
              {summary.party_a_scores && summary.party_b_scores && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                  {WEIGHT_META.map((axis) => {
                    const aVal = summary.party_a_scores?.[axis.key] ?? 0;
                    const bVal = summary.party_b_scores?.[axis.key] ?? 0;
                    return (
                      <div
                        key={axis.key}
                        className="rounded-xl bg-[#f5efe2] border-2 border-[#17140d] px-2 py-1.5 text-center"
                      >
                        <p className="text-[10px] font-extrabold uppercase text-[#4a4337]">
                          {axis.short}
                        </p>
                        <p className="text-xs font-extrabold text-[#17140d]">
                          <span className="text-[#ff5b57]">{aVal}</span>
                          <span className="text-[#706757] mx-0.5">/</span>
                          <span className="text-[#12b3a4]">{bVal}</span>
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="text-xs text-[#17140d] leading-relaxed">{summary.rationale}</p>
            </div>
          ))}
        </div>

        {/* 5. >15% Divergence Safeguard Alert Banner */}
        {audit.divergence_triggered && (
          <div className="rounded-2xl bg-[#ff5b57] text-white border-[3px] border-[#17140d] shadow-[4px_4px_0_#17140d] p-3.5 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[#ffc531]" />
            <div className="text-xs font-bold leading-relaxed">
              {audit.tie_breaker != null ? (
                <>
                  <strong>&gt;{thresholdPct}% Order-Bias Safeguard Triggered (Tie-Breaker Resolved):</strong>{" "}
                  Pass 1 and Pass 2 diverged by ±{audit.order_bias_delta}%, so Judge Kaya ran an
                  impartial 3rd side-by-side tie-breaker pass and averaged all 3 passes for the
                  final split.
                </>
              ) : (
                <>
                  <strong>&gt;{thresholdPct}% Order-Bias Safeguard Triggered (50–50 Draw Clamp):</strong>{" "}
                  Pass 1 and Pass 2 diverged by ±{audit.order_bias_delta}% with no tie-breaker pass
                  available, so Judge Kaya clamped the final ruling to a fair 50–50 draw.
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
