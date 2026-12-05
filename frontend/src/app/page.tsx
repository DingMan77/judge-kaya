"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Gavel,
  Loader2,
  Mic,
  Scale,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { BalanceScale } from "@/components/BalanceScale";
import { DebateClock } from "@/components/DebateClock";
import { EvidenceUploader } from "@/components/EvidenceUploader";
import { KayaMascot } from "@/components/KayaMascot";
import { MemphisConfetti } from "@/components/MemphisConfetti";
import { VerdictView } from "@/components/VerdictView";
import {
  fetchDemoCases,
  fetchMockVerdictByCaseId,
  requestLivePulseWithFallback,
  requestVerdictWithFallback,
  unmaskNames,
} from "@/lib/api";
import { playGavelTap, playRecordClick, playScaleChime, setSfxEnabled } from "@/lib/sound";
import type {
  DemoCase,
  EvidenceItem,
  EvidenceOwner,
  KayaMood,
  SpeakerId,
  TurnClip,
  VerdictResponse,
} from "@/types/kaya";

const DELIBERATION_STEPS = [
  "Hiding real names & extracting neutral facts...",
  "Cross-checking evidence & running swapped-order scoring...",
  "Writing your fair compromise & grow-together tip...",
];

const HERO_BARS = [
  { height: 52, color: "#ffc531", label: "Evid", score: "7.5" },
  { height: 68, color: "#ff5b57", label: "Comm", score: "8.0" },
  { height: 92, color: "#6b5be6", label: "Imp", score: "8.8" },
  { height: 84, color: "#12b3a4", label: "Cons", score: "8.5" },
];

function getDemoBadge(dc: DemoCase): string {
  if (dc.badge) return dc.badge;
  if (dc.dispute_type === "factual") return "Factual + Evidence";
  if (dc.dispute_type === "preference") return "Preference";
  if (dc.dispute_type === "mixed") {
    return dc.language && dc.language.toLowerCase() !== "english"
      ? `Mixed • ${dc.language.split("/")[0].trim()}`
      : "Mixed";
  }
  return "Showcase";
}

function getDemoBadgeColor(dc: DemoCase): string {
  if (dc.dispute_type === "factual") return "bg-[#ff5b57] text-white";
  if (dc.dispute_type === "preference") return "bg-[#12b3a4] text-white";
  return "bg-[#6b5be6] text-white";
}

export default function HomePage() {
  const [nameA, setNameA] = useState("Alex");
  const [nameB, setNameB] = useState("Jamie");
  const [turns, setTurns] = useState<TurnClip[]>([]);
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);

  const [scaleA, setScaleA] = useState(50);
  const [scaleB, setScaleB] = useState(50);
  const [momentumDelta, setMomentumDelta] = useState(0);
  const [reaction, setReaction] = useState(
    "Tap your button to share your side. Judge Kaya listens to both of you fairly!"
  );
  const [mood, setMood] = useState<KayaMood>("idle");
  const [isPulsing, setIsPulsing] = useState(false);

  const [isDeliberating, setIsDeliberating] = useState(false);
  const [deliberationStep, setDeliberationStep] = useState(0);
  const [verdict, setVerdict] = useState<VerdictResponse | null>(null);
  const [autoOpenAudit, setAutoOpenAudit] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [demoCases, setDemoCases] = useState<DemoCase[]>([]);
  const [sfxOn, setSfxOn] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);

  useEffect(() => {
    fetchDemoCases()
      .then(setDemoCases)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isDeliberating) return;
    setDeliberationStep(0);
    const t1 = setTimeout(() => setDeliberationStep(1), 2400);
    const t2 = setTimeout(() => setDeliberationStep(2), 5200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isDeliberating]);

  const scrollToCourtroom = () => {
    document.getElementById("courtroom")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleToggleSfx = () => {
    const next = !sfxOn;
    setSfxOn(next);
    setSfxEnabled(next);
    if (next) playRecordClick(true);
  };

  const triggerLivePulse = async (
    nextTurns: TurnClip[],
    nextEvidence: EvidenceItem[],
    overrideNameA?: string,
    overrideNameB?: string
  ) => {
    if (nextTurns.length === 0 && nextEvidence.length === 0) {
      setScaleA(50);
      setScaleB(50);
      setMomentumDelta(0);
      setReaction("Tap your button to share your side. Judge Kaya listens to both of you fairly!");
      setMood("idle");
      return;
    }
    setIsPulsing(true);
    try {
      const { data: res, offline } = await requestLivePulseWithFallback(nextTurns, nextEvidence);
      if (offline) setOfflineMode(true);
      setMomentumDelta(res.party_a_pct - scaleA);
      setScaleA(res.party_a_pct);
      setScaleB(res.party_b_pct);
      setReaction(unmaskNames(res.reaction, overrideNameA ?? nameA, overrideNameB ?? nameB));
      setMood(res.mood);
      playScaleChime();
    } catch {
      setMood("listening");
    } finally {
      setIsPulsing(false);
    }
  };

  const handleAddTurn = (clip: TurnClip) => {
    const nextTurns = [...turns, clip];
    setTurns(nextTurns);
    setErrorMsg(null);
    void triggerLivePulse(nextTurns, evidence);
  };

  const handleRemoveTurn = (id: string) => {
    const nextTurns = turns.filter((t) => t.id !== id);
    setTurns(nextTurns);
    void triggerLivePulse(nextTurns, evidence);
  };

  const handleAddEvidence = (items: EvidenceItem[]) => {
    if (items.length === 0) return;
    const nextEv = [...evidence, ...items].slice(0, 3);
    setEvidence(nextEv);
    setMood("peeking");
    void triggerLivePulse(turns, nextEv);
  };

  const handleUpdateEvidenceOwner = (id: string, owner: EvidenceOwner) => {
    const nextEv = evidence.map((e) => (e.id === id ? { ...e, owner } : e));
    setEvidence(nextEv);
    void triggerLivePulse(turns, nextEv);
  };

  const handleRemoveEvidence = (id: string) => {
    const nextEv = evidence.filter((e) => e.id !== id);
    setEvidence(nextEv);
    void triggerLivePulse(turns, nextEv);
  };

  const handleLoadDemo = (demo: DemoCase, shouldScroll = false) => {
    playRecordClick(true);
    setNameA(demo.partner_a_name);
    setNameB(demo.partner_b_name);
    const loadedTurns: TurnClip[] = demo.turns.map((t, idx) => ({
      id: `demo-${demo.id}-${idx}`,
      speaker: t.speaker,
      text: t.text,
      duration_seconds: t.duration_seconds,
    }));
    const loadedEvidence: EvidenceItem[] = (demo.evidence ?? []).map((ev, idx) => ({
      id: `demo-ev-${demo.id}-${idx}-${Date.now()}`,
      preview_url: `data:${ev.mime_type};base64,${ev.image_base64}`,
      image_base64: ev.image_base64,
      mime_type: ev.mime_type,
      owner: ev.owner,
      caption: ev.caption,
    }));
    setTurns(loadedTurns);
    setEvidence(loadedEvidence);
    setVerdict(null);
    setAutoOpenAudit(false);
    setErrorMsg(null);
    void triggerLivePulse(loadedTurns, loadedEvidence, demo.partner_a_name, demo.partner_b_name);
    if (shouldScroll) scrollToCourtroom();
  };

  const handlePreviewDivergence = async () => {
    setErrorMsg(null);
    setAutoOpenAudit(false);
    setIsDeliberating(true);
    setMood("thinking");
    playGavelTap();
    try {
      const res = await fetchMockVerdictByCaseId("divergence-demo");
      setOfflineMode(true);
      setVerdict(res);
      setScaleA(res.party_a_pct);
      setScaleB(res.party_b_pct);
      setMomentumDelta(0);
      setMood("gavel");
      setAutoOpenAudit(true);
      playGavelTap();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load divergence preview.");
      setMood("idle");
    } finally {
      setIsDeliberating(false);
    }
  };

  const handleRequestVerdict = async () => {
    setErrorMsg(null);
    setAutoOpenAudit(false);
    setIsDeliberating(true);
    setMood("thinking");
    playGavelTap();
    try {
      const { data: res, offline } = await requestVerdictWithFallback(turns, evidence);
      if (offline) setOfflineMode(true);
      setVerdict(res);
      setScaleA(res.party_a_pct);
      setScaleB(res.party_b_pct);
      setMomentumDelta(0);
      setMood("gavel");
      playGavelTap();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate verdict.");
      setMood("idle");
    } finally {
      setIsDeliberating(false);
    }
  };

  const handleReset = () => {
    setTurns([]);
    setEvidence([]);
    setVerdict(null);
    setAutoOpenAudit(false);
    setErrorMsg(null);
    setScaleA(50);
    setScaleB(50);
    setMomentumDelta(0);
    setReaction("Tap your button to share your side. Judge Kaya listens to both of you fairly!");
    setMood("idle");
  };

  const hasA = turns.some((t) => t.speaker === "party_a");
  const hasB = turns.some((t) => t.speaker === "party_b");
  const canJudge = hasA && hasB && !isDeliberating;

  return (
    <div className="min-h-screen bg-[#f5efe2] text-[#17140d] overflow-x-hidden">
      {/* HERO WRAPPER WITH ANIMATED MEMPHIS CONFETTI */}
      <div className="relative overflow-hidden">
        <MemphisConfetti />

        {/* 1. MINIMAL TOP NAV */}
        <nav className="relative z-10 max-w-[1320px] mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-4">
          <a href="#" className="inline-flex items-center gap-3 group">
            <span className="w-[42px] h-[42px] rounded-xl bg-[#ffc531] border-[3px] border-[#17140d] shadow-[5px_5px_0_#17140d] flex items-center justify-center">
              <svg viewBox="0 0 32 32" className="w-6 h-6">
                <path
                  d="M5 18 C9 8, 14 24, 19 14 C23 7, 26 18, 28 14"
                  fill="none"
                  stroke="#17140d"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="font-display font-extrabold text-[26px] tracking-tight text-[#17140d]">
              Judge Kaya
            </span>
          </a>

          <div className="hidden md:flex items-center gap-8 text-[15px] font-medium text-[#17140d]">
            <a href="#courtroom" className="hover:text-[#ff5b57] transition-colors">
              Courtroom
            </a>
            <a href="#features" className="hover:text-[#ff5b57] transition-colors">
              How it works
            </a>
            <a href="#features" className="hover:text-[#ff5b57] transition-colors">
              Fairness
            </a>
            <button
              type="button"
              onClick={() => {
                if (demoCases[0]) handleLoadDemo(demoCases[0], true);
                else scrollToCourtroom();
              }}
              className="hover:text-[#ff5b57] transition-colors cursor-pointer"
            >
              Demo
            </button>
          </div>

          <button
            type="button"
            onClick={scrollToCourtroom}
            className="memphis-btn-sm px-5 py-2.5 rounded-[14px] bg-[#12b3a4] text-white text-sm font-bold cursor-pointer"
          >
            Start a case
          </button>
        </nav>

        {/* 2. ASYMMETRIC HERO GRID */}
        <section className="relative z-10 max-w-[1320px] mx-auto px-5 sm:px-8 pt-6 pb-16 sm:pt-10 sm:pb-24 grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-12 lg:gap-10 items-center">
          {/* Left Hero Column */}
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#6b5be6] text-white text-xs sm:text-sm font-bold uppercase tracking-wide border-[3px] border-[#17140d] shadow-[5px_5px_0_#17140d]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ffc531] border-2 border-[#17140d]" />
              <span>NEW - Gemini 4 Swapped-Order Fairness</span>
            </div>

            <h1 className="font-display font-extrabold text-[48px] sm:text-[64px] lg:text-[74px] leading-[0.98] tracking-[-0.03em] text-[#17140d]">
              Settle debates{" "}
              <span className="marker-word marker-mustard">actually</span>{" "}
              <span className="marker-word marker-teal">fairly.</span>
            </h1>

            <p className="text-base sm:text-[19px] leading-relaxed text-[#3e382d] max-w-xl">
              Everyday arguments about the aircon, dinner plans, or who forgot to book escalate fast. Both partners speak by voice, drop chat screenshots, and Judge Kaya returns an objective split with a warm compromise.
            </p>

            {/* Dual CTA Row */}
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={scrollToCourtroom}
                className="memphis-btn px-7 py-4 rounded-[14px] bg-[#ff5b57] text-white font-display font-extrabold text-base sm:text-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Start a case</span>
                <ArrowRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (demoCases[0]) handleLoadDemo(demoCases[0], true);
                  else scrollToCourtroom();
                }}
                className="memphis-btn px-7 py-4 rounded-[14px] bg-white text-[#17140d] font-display font-extrabold text-base sm:text-lg cursor-pointer"
              >
                Load Aircon demo
              </button>
            </div>

            {/* Trust Row */}
            <div className="flex items-center gap-4 pt-2">
              <div className="flex -space-x-3">
                {[
                  { letter: "A", bg: "#ff5b57", text: "#ffffff" },
                  { letter: "J", bg: "#12b3a4", text: "#ffffff" },
                  { letter: "S", bg: "#6b5be6", text: "#ffffff" },
                  { letter: "K", bg: "#ffc531", text: "#17140d" },
                ].map((av) => (
                  <span
                    key={av.letter}
                    className="w-10 h-10 rounded-full border-[3px] border-[#17140d] font-display font-extrabold text-sm flex items-center justify-center"
                    style={{ backgroundColor: av.bg, color: av.text }}
                  >
                    {av.letter}
                  </span>
                ))}
              </div>
              <p className="text-xs sm:text-sm font-medium text-[#3e382d] leading-snug">
                <strong className="font-extrabold text-[#17140d]">
                  Built for couples, roommates &amp; friends.
                </strong>
                <br />
                Zero login, zero stored chats, scored twice with order swapped.
              </p>
            </div>
          </div>

          {/* Right Hero Column: Tilted (-2deg) Product Mockup Card */}
          <div className="flex justify-center lg:justify-end">
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                if (demoCases[0]) handleLoadDemo(demoCases[0], true);
                else scrollToCourtroom();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (demoCases[0]) handleLoadDemo(demoCases[0], true);
                  else scrollToCourtroom();
                }
              }}
              className="memphis-card w-full max-w-[520px] rounded-[22px] overflow-hidden -rotate-2 transition-transform hover:rotate-0 duration-300 cursor-pointer text-left"
            >
              {/* Browser Chrome */}
              <div className="bg-[#f5efe2] border-b-[3px] border-[#17140d] px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-[#ff5b57] border-2 border-[#17140d]" />
                  <span className="w-3.5 h-3.5 rounded-full bg-[#ffc531] border-2 border-[#17140d]" />
                  <span className="w-3.5 h-3.5 rounded-full bg-[#12b3a4] border-2 border-[#17140d]" />
                </div>
                <span className="text-xs font-extrabold text-[#17140d] tracking-tight">
                  Case #042 - Aircon 22°C vs 26°C
                </span>
                <span className="text-[11px] font-extrabold text-[#6b5be6]">Live</span>
              </div>

              {/* Card Body */}
              <div className="p-5 sm:p-6 bg-white space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-extrabold text-xl text-[#17140d]">
                    Objective rubric split
                  </h2>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#17140d] text-[#ffc531] text-xs font-extrabold border-2 border-[#17140d]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#12b3a4]" />
                    <span>Verified Fair • ±2% Order Bias</span>
                  </span>
                </div>

                {/* 4-Axis Memphis Rubric Chart */}
                <div className="rounded-2xl bg-[#f5efe2] border-[3px] border-[#17140d] p-4">
                  <div className="h-36 flex items-end justify-between gap-3">
                    {HERO_BARS.map((bar) => (
                      <div
                        key={bar.label}
                        className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                      >
                        <span className="text-[11px] font-extrabold text-[#17140d]">
                          {bar.score}
                        </span>
                        <div
                          className="w-full rounded-t-lg border-2 border-[#17140d]"
                          style={{ height: `${bar.height}%`, backgroundColor: bar.color }}
                        />
                        <span className="text-[11px] font-extrabold text-[#17140d]">
                          {bar.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3-Item Fairness Checklist */}
                <div className="space-y-2">
                  {[
                    { label: "Names hidden to Party A / Party B", checked: true },
                    { label: "Scored twice with speaking order swapped", checked: true },
                    { label: "Agree on 24.5°C + iced teh tarik date", checked: false },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center gap-3 rounded-xl border-2 border-[#17140d] px-3.5 py-2 bg-white"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border-2 border-[#17140d] flex items-center justify-center shrink-0 ${
                          item.checked ? "bg-[#12b3a4] text-white" : "bg-[#f5efe2]"
                        }`}
                      >
                        {item.checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-[#17140d]">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Interactive CTA Footer */}
                <div className="pt-1 flex items-center justify-between text-xs font-extrabold text-[#6b5be6]">
                  <span>46% Alex — 54% Jamie</span>
                  <span className="inline-flex items-center gap-1 text-[#ff5b57]">
                    <span>Try this case live</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 3. FULL-BLEED BLACK LOGO STRIP */}
      <section className="w-full bg-[#17140d] border-y-[3px] border-[#17140d] py-6">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 flex flex-col md:flex-row items-center justify-between gap-5">
          <span className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#ffc531]">
            POWERED BY &amp; BUILT FOR
          </span>
          <div className="flex flex-wrap items-center justify-center gap-7 sm:gap-11">
            {["Gemini 4", "Cloud Run", "Dual-Pass Eval", "Voice + Vision", "Zero Storage"].map(
              (word) => (
                <span
                  key={word}
                  className="font-display font-bold text-lg sm:text-xl text-[#f5efe2]/85 tracking-tight"
                >
                  {word}
                </span>
              )
            )}
          </div>
        </div>
      </section>

      {/* 4. CENTERED FEATURES SECTION */}
      <section id="features" className="max-w-[1320px] mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#6b5be6] text-white text-xs font-extrabold uppercase tracking-wider border-[3px] border-[#17140d] shadow-[4px_4px_0_#17140d]">
            WHY JUDGE KAYA
          </span>
          <h2 className="font-display font-extrabold text-3xl sm:text-[46px] leading-[1.06] tracking-tight text-[#17140d]">
            Loud talkers win arguments.
            <br />
            Judge Kaya keeps it fair.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              title: "Two-Button Debate Clock",
              copy: "Dedicated tap-to-speak buttons on one screen stop interruptions from confusing the mic. Up to 90s per partner plus a text fallback.",
              color: "#ff5b57",
              icon: Mic,
            },
            {
              title: "Objective 4-Axis Rubric",
              copy: "Claims are stripped of sarcasm and eloquence first, then scored on evidence, prior commitment, practical impact, and constructiveness.",
              color: "#12b3a4",
              icon: Scale,
            },
            {
              title: "Swapped-Order Proof",
              copy: "Real names stay hidden while Gemini 4 scores the case twice with speaking order flipped. Open the Fairness X-Ray to inspect both passes.",
              color: "#6b5be6",
              icon: ShieldCheck,
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="memphis-card rounded-[22px] p-6 relative overflow-hidden space-y-4"
              >
                <div
                  className="w-[62px] h-[62px] rounded-2xl border-[3px] border-[#17140d] shadow-[5px_5px_0_#17140d] flex items-center justify-center text-white"
                  style={{ backgroundColor: feat.color }}
                >
                  <Icon className="w-7 h-7" />
                </div>
                <h3 className="font-display font-bold text-xl text-[#17140d]">
                  {feat.title}
                </h3>
                <p className="text-[15px] leading-relaxed text-[#3e382d] relative z-10">
                  {feat.copy}
                </p>
                <div
                  aria-hidden="true"
                  className="w-28 h-28 rounded-full absolute -bottom-10 -right-10 opacity-20"
                  style={{ backgroundColor: feat.color }}
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. LIVE INTERACTIVE COURTROOM */}
      <section
        id="courtroom"
        className="max-w-4xl mx-auto px-4 sm:px-6 pt-4 pb-24 space-y-6"
      >
        <div className="space-y-4 border-b-[3px] border-[#17140d] pb-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-[#ffc531] text-[#17140d] border-2 border-[#17140d]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Live Courtroom</span>
                </span>
                {offlineMode && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full bg-[#17140d] text-[#ffc531] border-2 border-[#17140d]">
                    <WifiOff className="w-3.5 h-3.5" />
                    <span>Offline Showcase Mode (GEMINI_API_KEY unset)</span>
                  </span>
                )}
              </div>
              <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-[#17140d] tracking-tight">
                State your case to Kaya
              </h2>
            </div>

            <button
              type="button"
              onClick={handleToggleSfx}
              aria-pressed={sfxOn}
              className={`memphis-btn-sm inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[14px] text-xs font-extrabold cursor-pointer ${
                sfxOn ? "bg-[#ffc531] text-[#17140d]" : "bg-white text-[#5c5446]"
              }`}
            >
              {sfxOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>{sfxOn ? "SFX On" : "Muted"}</span>
            </button>
          </div>

          {!verdict && (
            <details className="group rounded-[18px] bg-white border-[2.5px] border-[#17140d] shadow-[4px_4px_0_#17140d] px-4 py-2.5">
              <summary className="flex items-center justify-between gap-2 cursor-pointer list-none text-xs font-extrabold uppercase tracking-wider text-[#4a4337] select-none">
                <span className="inline-flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-[#ffc531] text-[#17140d] border-2 border-[#17140d] text-[10px]">
                    DEMO
                  </span>
                  <span>Sample Cases &amp; Safeguard Preview</span>
                </span>
                <span className="text-[#17140d] text-xs font-extrabold group-open:rotate-180 transition-transform">
                  ▾
                </span>
              </summary>
              <div className="pt-3 mt-2.5 border-t-2 border-[#17140d] flex flex-wrap items-center gap-2">
                {demoCases.length > 0 && (
                  <>
                    <span className="text-xs font-extrabold text-[#4a4337]">Try scenario:</span>
                    {demoCases.map((dc) => (
                      <button
                        key={dc.id}
                        type="button"
                        onClick={() => handleLoadDemo(dc, false)}
                        className="memphis-btn-sm inline-flex items-center gap-2 text-xs font-extrabold px-3.5 py-1.5 rounded-full bg-white text-[#17140d] cursor-pointer"
                      >
                        <span>{dc.title}</span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-[#17140d] ${getDemoBadgeColor(
                            dc
                          )}`}
                        >
                          {getDemoBadge(dc)}
                        </span>
                      </button>
                    ))}
                  </>
                )}
                <button
                  type="button"
                  onClick={handlePreviewDivergence}
                  disabled={isDeliberating}
                  className="memphis-btn-sm inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-1.5 rounded-full bg-[#6b5be6] text-white cursor-pointer disabled:opacity-50"
                >
                  <span>⚖️ Preview &gt;15% Divergence Safeguard</span>
                </button>
              </div>
            </details>
          )}
        </div>

        {isDeliberating ? (
          <div className="memphis-card rounded-[24px] p-8 sm:p-10 text-center space-y-5">
            <div className="flex justify-center">
              <KayaMascot mood="gavel" size={116} />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-2xl font-extrabold text-[#17140d]">
                Judge Kaya is Deliberating...
              </h3>
              <p className="text-sm font-bold text-[#6b5be6] inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{DELIBERATION_STEPS[deliberationStep]}</span>
              </p>
            </div>
            <div className="max-w-md mx-auto space-y-2 text-left pt-2">
              {DELIBERATION_STEPS.map((step, i) => (
                <div
                  key={step}
                  className={`text-xs font-extrabold px-4 py-2.5 rounded-xl border-2 border-[#17140d] transition-all ${
                    i <= deliberationStep
                      ? "bg-[#ffc531] text-[#17140d]"
                      : "bg-[#f5efe2] text-[#706757]"
                  }`}
                >
                  {i + 1}. {step}
                </div>
              ))}
            </div>
          </div>
        ) : verdict ? (
          <VerdictView
            verdict={verdict}
            nameA={nameA}
            nameB={nameB}
            offlineMode={offlineMode}
            initialAuditOpen={autoOpenAudit}
            onReset={handleReset}
          />
        ) : (
          <div className="space-y-5">
            <BalanceScale
              partyAPct={scaleA}
              partyBPct={scaleB}
              nameA={nameA}
              nameB={nameB}
              reaction={reaction}
              mood={mood}
              momentumDelta={momentumDelta}
              isLiveUpdating={isPulsing}
            />

            <DebateClock
              nameA={nameA}
              nameB={nameB}
              onNameAChange={setNameA}
              onNameBChange={setNameB}
              turns={turns}
              onAddTurn={handleAddTurn}
              onRemoveTurn={handleRemoveTurn}
              onClearCase={handleReset}
              onRecordingChange={(spk: SpeakerId | null) => {
                if (spk) {
                  setMood("listening");
                  setReaction(
                    `Listening closely to ${
                      spk === "party_a" ? nameA || "Partner A" : nameB || "Partner B"
                    }...`
                  );
                }
              }}
            />

            <EvidenceUploader
              nameA={nameA}
              nameB={nameB}
              evidence={evidence}
              onAddEvidence={handleAddEvidence}
              onUpdateOwner={handleUpdateEvidenceOwner}
              onRemoveEvidence={handleRemoveEvidence}
            />

            {errorMsg && (
              <div className="rounded-2xl bg-[#ff5b57] text-white border-[3px] border-[#17140d] shadow-[5px_5px_0_#17140d] p-4 text-xs sm:text-sm font-bold">
                {errorMsg}
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={handleRequestVerdict}
                disabled={!canJudge}
                className="memphis-btn w-full py-4 px-6 rounded-[16px] bg-[#ff5b57] disabled:bg-[#e7decb] disabled:text-[#5c5446] text-white font-display font-extrabold text-lg flex items-center justify-center gap-2.5 cursor-pointer disabled:cursor-not-allowed"
              >
                <Gavel className="w-5 h-5" />
                <span>
                  {canJudge
                    ? "Bang the Gavel - Get Fair Verdict"
                    : "Both partners need at least 1 turn first"}
                </span>
              </button>
              <p className="text-center text-xs font-medium text-[#4a4337] mt-3">
                Privacy-first: nothing is saved to any database. Names stay on your device while Gemini 4 scores both orders fairly.
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
