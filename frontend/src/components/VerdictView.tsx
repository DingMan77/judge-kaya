"use client";

import { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  HeartHandshake,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sprout,
  WifiOff,
} from "lucide-react";
import { BalanceScale } from "./BalanceScale";
import { FairnessAuditDrawer } from "./FairnessAuditDrawer";
import { unmaskNames } from "@/lib/api";
import type { EvidenceFinding, VerdictResponse } from "@/types/kaya";

interface VerdictViewProps {
  verdict: VerdictResponse;
  nameA: string;
  nameB: string;
  offlineMode?: boolean;
  initialAuditOpen?: boolean;
  onReset: () => void;
}

function slugifyName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "partner";
}

export function VerdictView({
  verdict,
  nameA,
  nameB,
  offlineMode = false,
  initialAuditOpen = false,
  onReset,
}: VerdictViewProps) {
  const [auditOpen, setAuditOpen] = useState(initialAuditOpen);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialAuditOpen) {
      setAuditOpen(true);
    }
  }, [initialAuditOpen]);

  const labelA = nameA.trim() || "Partner A";
  const labelB = nameB.trim() || "Partner B";
  const u = (text: string) => unmaskNames(text, labelA, labelB);

  const handleCopySummary = async () => {
    const lines = [
      `Judge Kaya Verdict: ${u(verdict.headline)}`,
      `Split: ${labelA} ${verdict.party_a_pct}% — ${verdict.party_b_pct}% ${labelB} (Verified Fair • ±${verdict.fairness_audit.order_bias_delta}% Order Bias)`,
      `Compromise: ${u(verdict.compromise)}`,
      `Small Activity: ${u(verdict.shared_activity)}`,
    ].join("\n");

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(lines);
      } else {
        const ta = document.createElement("textarea");
        ta.value = lines;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const getSupportsPill = (supports: EvidenceFinding["supports"]) => {
    switch (supports) {
      case "party_a":
        return { label: `Supports ${labelA}`, cls: "bg-[#ff5b57] text-white" };
      case "party_b":
        return { label: `Supports ${labelB}`, cls: "bg-[#12b3a4] text-white" };
      case "both":
        return { label: "Supports Both", cls: "bg-[#6b5be6] text-white" };
      default:
        return { label: "Neutral / Neither", cls: "bg-[#f5efe2] text-[#17140d]" };
    }
  };

  const handleDownloadCard = async () => {
    if (!cardRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#f5efe2",
      });
      const link = document.createElement("a");
      link.download = `judge-kaya-verdict-${slugifyName(labelA)}-${slugifyName(labelB)}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-5">
      {offlineMode && (
        <div className="rounded-2xl bg-[#ffc531] text-[#17140d] border-[3px] border-[#17140d] shadow-[4px_4px_0_#17140d] px-4 py-2.5 flex items-center gap-2 text-xs font-extrabold">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            Offline Showcase Mode (GEMINI_API_KEY unset) — Verdict scored via deterministic Python dual-pass engine.
          </span>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setAuditOpen(true)}
          className="memphis-btn-sm inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-[#6b5be6] text-white text-xs font-extrabold cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-[#ffc531]" />
          <span>
            VERIFIED FAIR • ±{verdict.fairness_audit.order_bias_delta}% ORDER BIAS (Inspect X-Ray)
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopySummary}
            className="memphis-btn-sm inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-[#12b3a4] text-white text-xs font-extrabold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "✓ Copied!" : "Copy Summary"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCard}
            disabled={downloading}
            className="memphis-btn-sm inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-[#ffc531] text-[#17140d] text-xs font-extrabold cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading ? "Saving..." : "Save Verdict Card"}</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            className="memphis-btn-sm inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-white text-[#17140d] text-xs font-extrabold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Case</span>
          </button>
        </div>
      </div>

      {/* Downloadable Memphis Verdict Card */}
      <div
        ref={cardRef}
        className="memphis-card rounded-[24px] !bg-[#f5efe2] p-4 sm:p-6 space-y-5"
      >
        <BalanceScale
          partyAPct={verdict.party_a_pct}
          partyBPct={verdict.party_b_pct}
          nameA={labelA}
          nameB={labelB}
          reaction={u(verdict.headline)}
          mood="gavel"
          isFinal
        />

        {/* Verified Fair Seal inside PNG Verdict Card */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#17140d] text-white border-[3px] border-[#17140d] px-4 py-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
            <ShieldCheck className="w-4 h-4 text-[#12b3a4] shrink-0" />
            <span className="text-[#ffc531]">
              VERIFIED FAIR • ±{verdict.fairness_audit.order_bias_delta}% ORDER BIAS
            </span>
          </div>
          <span className="text-[11px] font-bold text-[#f5efe2]">
            {verdict.fairness_audit.consistency_label} • Anonymized Dual-Pass
          </span>
        </div>

        {/* Objective 4-Axis Scorecard */}
        <div className="memphis-card-sm rounded-[20px] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-extrabold text-[#17140d]">
                Objective 4-Axis Scorecard
              </h3>
              <p className="text-xs font-medium text-[#4a4337]">
                Weighted for a <strong className="capitalize">{verdict.dispute_type}</strong>{" "}
                dispute, averaged across swapped speaking orders
              </p>
            </div>
            <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-[#ffc531] border-2 border-[#17140d] text-[#17140d]">
              {verdict.detected_language}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs font-extrabold px-1 pt-2 border-t-2 border-[#17140d]">
            <span className="inline-flex items-center gap-1.5 text-[#17140d]">
              <span className="w-3 h-3 rounded-full bg-[#ff5b57] border-2 border-[#17140d]" />
              {labelA} (left bars)
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#17140d]">
              {labelB} (right bars)
              <span className="w-3 h-3 rounded-full bg-[#12b3a4] border-2 border-[#17140d]" />
            </span>
          </div>

          <div className="space-y-3">
            {verdict.scorecard.map((row) => (
              <div key={row.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#17140d]">
                    {row.label}{" "}
                    <span className="text-[#6b5be6]">({Math.round(row.weight * 100)}%)</span>
                  </span>
                  <span className="text-[#17140d]">
                    <span className="text-[#ff5b57] font-extrabold">
                      {row.party_a_score.toFixed(1)}
                    </span>
                    {" vs "}
                    <span className="text-[#12b3a4] font-extrabold">
                      {row.party_b_score.toFixed(1)}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-3.5 rounded-full bg-[#f5efe2] border-2 border-[#17140d] overflow-hidden flex justify-end">
                    <div
                      className="h-full bg-[#ff5b57]"
                      style={{ width: `${Math.min(100, row.party_a_score * 10)}%` }}
                    />
                  </div>
                  <div className="h-3.5 rounded-full bg-[#f5efe2] border-2 border-[#17140d] overflow-hidden">
                    <div
                      className="h-full bg-[#12b3a4]"
                      style={{ width: `${Math.min(100, row.party_b_score * 10)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Both Sides Heard */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="memphis-card-sm rounded-[20px] p-4 space-y-2.5">
            <span className="inline-block text-xs font-extrabold px-3 py-1 rounded-full bg-[#ff5b57] text-white border-2 border-[#17140d]">
              {labelA}&apos;s Side Heard
            </span>
            <p className="text-xs sm:text-sm text-[#17140d] font-medium leading-relaxed">
              {u(verdict.party_a_restatement)}
            </p>
            <ul className="space-y-1.5 pt-1">
              {verdict.party_a_valid_points.map((pt, i) => (
                <li key={i} className="flex items-start gap-2 text-xs font-medium text-[#17140d]">
                  <CheckCircle2 className="w-4 h-4 text-[#ff5b57] shrink-0 mt-0.5" />
                  <span>{u(pt)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="memphis-card-sm rounded-[20px] p-4 space-y-2.5">
            <span className="inline-block text-xs font-extrabold px-3 py-1 rounded-full bg-[#12b3a4] text-white border-2 border-[#17140d]">
              {labelB}&apos;s Side Heard
            </span>
            <p className="text-xs sm:text-sm text-[#17140d] font-medium leading-relaxed">
              {u(verdict.party_b_restatement)}
            </p>
            <ul className="space-y-1.5 pt-1">
              {verdict.party_b_valid_points.map((pt, i) => (
                <li key={i} className="flex items-start gap-2 text-xs font-medium text-[#17140d]">
                  <CheckCircle2 className="w-4 h-4 text-[#12b3a4] shrink-0 mt-0.5" />
                  <span>{u(pt)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Compromise, Grow Together, Shared Activity */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="memphis-card-sm rounded-[20px] p-4 space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#12b3a4] text-white border-2 border-[#17140d]">
              <HeartHandshake className="w-3.5 h-3.5" />
              <span>Fair Compromise</span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-[#17140d] leading-relaxed">
              {u(verdict.compromise)}
            </p>
          </div>

          <div className="memphis-card-sm rounded-[20px] p-4 space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#6b5be6] text-white border-2 border-[#17140d]">
              <Sprout className="w-3.5 h-3.5" />
              <span>Grow Together Tip</span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-[#17140d] leading-relaxed">
              {u(verdict.growth_tip)}
            </p>
          </div>

          <div className="memphis-card-sm rounded-[20px] p-4 space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#ffc531] text-[#17140d] border-2 border-[#17140d]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Small Activity</span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-[#17140d] leading-relaxed">
              {u(verdict.shared_activity)}
            </p>
          </div>
        </div>

        {/* Evidence Exhibits Reviewed with Color-Coded Supports Pill */}
        {verdict.evidence_findings.length > 0 && (
          <div className="memphis-card-sm rounded-[20px] p-4 space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#6b5be6]">
              Evidence Exhibits Reviewed
            </h4>
            <div className="space-y-2">
              {verdict.evidence_findings.map((ef, idx) => {
                const pill = getSupportsPill(ef.supports);
                return (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 rounded-xl bg-[#f5efe2] border-2 border-[#17140d] p-2.5"
                  >
                    <p className="text-xs font-medium text-[#17140d] leading-relaxed">
                      <strong>Exhibit #{ef.evidence_index + 1}:</strong> {u(ef.summary)}
                    </p>
                    <span
                      className={`shrink-0 self-start text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border-2 border-[#17140d] ${pill.cls}`}
                    >
                      {pill.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="pt-3 border-t-[3px] border-[#17140d] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-bold text-[#17140d]">
          <p className="italic">&ldquo;{u(verdict.kaya_signoff)}&rdquo;</p>
          <span className="font-display font-extrabold px-3 py-1 rounded-full bg-[#17140d] text-[#ffc531] shrink-0">
            Judge Kaya x Gemini 4
          </span>
        </div>
      </div>

      <FairnessAuditDrawer
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        audit={verdict.fairness_audit}
        nameA={labelA}
        nameB={labelB}
        partyAClaims={verdict.party_a_claims}
        partyBClaims={verdict.party_b_claims}
      />
    </div>
  );
}
