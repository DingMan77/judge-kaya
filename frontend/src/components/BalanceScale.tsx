"use client";

import { Sparkles, TrendingUp } from "lucide-react";
import { KayaMascot } from "./KayaMascot";
import { RollingCounter } from "./RollingCounter";
import type { KayaMood } from "@/types/kaya";

interface BalanceScaleProps {
  partyAPct: number;
  partyBPct: number;
  nameA: string;
  nameB: string;
  reaction: string;
  mood: KayaMood;
  momentumDelta?: number;
  isLiveUpdating?: boolean;
  isFinal?: boolean;
}

const MOOD_LABELS: Record<KayaMood, string> = {
  idle: "Ready",
  listening: "Listening",
  peeking: "Inspecting Exhibit",
  surprised: "Plot Twist!",
  thinking: "Weighing",
  gavel: "Ruling In",
};

export function BalanceScale({
  partyAPct,
  partyBPct,
  nameA,
  nameB,
  reaction,
  mood,
  momentumDelta = 0,
  isLiveUpdating = false,
  isFinal = false,
}: BalanceScaleProps) {
  const delta = partyBPct - partyAPct;
  const tiltDeg = Math.max(-18, Math.min(18, delta * 0.35));

  const labelA = nameA.trim() || "Partner A";
  const labelB = nameB.trim() || "Partner B";

  const momentumText =
    momentumDelta > 0
      ? `+${momentumDelta}% ${labelA}`
      : momentumDelta < 0
      ? `+${Math.abs(momentumDelta)}% ${labelB}`
      : partyAPct === partyBPct
      ? "Balanced 50-50"
      : partyAPct > partyBPct
      ? `${labelA} leads +${partyAPct - partyBPct}%`
      : `${labelB} leads +${partyBPct - partyAPct}%`;

  const momentumBg =
    momentumDelta > 0
      ? "bg-[#ff5b57] text-white"
      : momentumDelta < 0
      ? "bg-[#12b3a4] text-white"
      : "bg-[#ffc531] text-[#17140d]";

  return (
    <div className="memphis-card rounded-[22px] p-5 sm:p-6">
      <div className="flex items-center gap-4 mb-4">
        <KayaMascot mood={mood} size={78} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#6b5be6] text-white border-[2.5px] border-[#17140d] shadow-[3px_3px_0_#17140d]">
              <Sparkles className="w-3 h-3 text-[#ffc531]" />
              {isFinal
                ? "Official Ruling"
                : isLiveUpdating
                ? "Kaya is weighing..."
                : "Live Balance Scale"}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#f5efe2] text-[#17140d] border-2 border-[#17140d]">
              {MOOD_LABELS[mood]}
            </span>
            {!isFinal && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border-2 border-[#17140d] ${momentumBg}`}
              >
                <TrendingUp className="w-3 h-3" />
                <span>{momentumText}</span>
              </span>
            )}
          </div>
          <p className="text-sm sm:text-base font-bold text-[#17140d] leading-snug">
            &ldquo;{reaction}&rdquo;
          </p>
        </div>
      </div>

      <div className="relative flex flex-col items-center">
        <svg viewBox="0 0 320 135" className="w-full max-w-[350px] h-auto overflow-visible">
          {/* Base pedestal */}
          <rect
            x="112"
            y="116"
            width="96"
            height="12"
            rx="6"
            fill="#ffc531"
            stroke="#17140d"
            strokeWidth="3"
          />
          <rect
            x="134"
            y="106"
            width="52"
            height="12"
            rx="4"
            fill="#6b5be6"
            stroke="#17140d"
            strokeWidth="3"
          />
          {/* Center pillar */}
          <rect x="154" y="24" width="12" height="84" rx="5" fill="#17140d" />
          <circle cx="160" cy="24" r="10" fill="#ffc531" stroke="#17140d" strokeWidth="3" />

          {/* Tilting beam */}
          <g
            style={{
              transform: `rotate(${tiltDeg}deg)`,
              transformOrigin: "160px 24px",
              transition: "transform 700ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
          >
            <rect x="44" y="19" width="232" height="10" rx="5" fill="#17140d" />

            {/* Left pan (Party A - Coral) */}
            <g
              style={{
                transform: `rotate(${-tiltDeg}deg)`,
                transformOrigin: "58px 24px",
                transition: "transform 700ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              }}
            >
              <line x1="58" y1="27" x2="36" y2="75" stroke="#17140d" strokeWidth="3" />
              <line x1="58" y1="27" x2="80" y2="75" stroke="#17140d" strokeWidth="3" />
              <path
                d="M26 75 Q58 95 90 75 Z"
                fill="#ff5b57"
                stroke="#17140d"
                strokeWidth="3"
              />
              <rect
                x="34"
                y="92"
                width="48"
                height="22"
                rx="11"
                fill="#ffffff"
                stroke="#17140d"
                strokeWidth="2.5"
              />
              <text
                x="58"
                y="107"
                textAnchor="middle"
                className="fill-[#17140d] font-extrabold text-[12px]"
              >
                {partyAPct}%
              </text>
            </g>

            {/* Right pan (Party B - Teal) */}
            <g
              style={{
                transform: `rotate(${-tiltDeg}deg)`,
                transformOrigin: "262px 24px",
                transition: "transform 700ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              }}
            >
              <line x1="262" y1="27" x2="240" y2="75" stroke="#17140d" strokeWidth="3" />
              <line x1="262" y1="27" x2="284" y2="75" stroke="#17140d" strokeWidth="3" />
              <path
                d="M230 75 Q262 95 294 75 Z"
                fill="#12b3a4"
                stroke="#17140d"
                strokeWidth="3"
              />
              <rect
                x="238"
                y="92"
                width="48"
                height="22"
                rx="11"
                fill="#ffffff"
                stroke="#17140d"
                strokeWidth="2.5"
              />
              <text
                x="262"
                y="107"
                textAnchor="middle"
                className="fill-[#17140d] font-extrabold text-[12px]"
              >
                {partyBPct}%
              </text>
            </g>
          </g>
        </svg>

        {/* Split Bar */}
        <div className="w-full mt-3">
          <div className="flex justify-between items-center text-xs sm:text-sm font-bold mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[#17140d] truncate max-w-[48%]">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#ff5b57] border-2 border-[#17140d] shrink-0" />
              <span className="truncate">{labelA}</span>
              <RollingCounter
                value={partyAPct}
                places={[10, 1]}
                fontSize={22}
                padding={4}
                gap={1}
                horizontalPadding={2}
                textColor="#ff5b57"
                fontWeight={800}
                gradientHeight={6}
                gradientFrom="#ffffff"
              />
              <span className="text-[#ff5b57] font-extrabold">%</span>
            </span>
            <span className="inline-flex items-center justify-end gap-1.5 text-[#17140d] truncate max-w-[48%]">
              <RollingCounter
                value={partyBPct}
                places={[10, 1]}
                fontSize={22}
                padding={4}
                gap={1}
                horizontalPadding={2}
                textColor="#12b3a4"
                fontWeight={800}
                gradientHeight={6}
                gradientFrom="#ffffff"
              />
              <span className="text-[#12b3a4] font-extrabold">%</span>
              <span className="truncate">{labelB}</span>
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#12b3a4] border-2 border-[#17140d] shrink-0" />
            </span>
          </div>
          <div className="h-5 w-full rounded-full bg-[#f5efe2] border-[3px] border-[#17140d] overflow-hidden flex">
            <div
              className="h-full bg-[#ff5b57] border-r-[3px] border-[#17140d] transition-all duration-700 ease-out"
              style={{ width: `${partyAPct}%` }}
            />
            <div
              className="h-full bg-[#12b3a4] transition-all duration-700 ease-out"
              style={{ width: `${partyBPct}%` }}
            />
          </div>
          {!isFinal && (
            <p className="text-[11px] font-bold text-[#5c5446] text-center mt-2">
              Visual pulse only — discarded before official verdict
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
