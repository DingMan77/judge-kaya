import type {
  DemoCase,
  EvidenceItem,
  PulseResponse,
  TranscribeResponse,
  TurnClip,
  VerdictResponse,
} from "@/types/kaya";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface FallbackResult<T> {
  data: T;
  offline: boolean;
}

function serializePayload(turns: TurnClip[], evidence: EvidenceItem[]) {
  return {
    turns: turns.map((t) => ({
      speaker: t.speaker,
      text: t.text && t.text.trim() ? t.text.trim() : null,
      // Omit raw audio_base64 when transcript text already exists to keep multi-turn payloads lightweight
      audio_base64: t.text && t.text.trim() ? null : t.audio_base64 ?? null,
      audio_mime_type: t.audio_mime_type ?? "audio/webm",
      duration_seconds: t.duration_seconds,
    })),
    evidence: evidence.map((e) => ({
      image_base64: e.image_base64,
      mime_type: e.mime_type,
      owner: e.owner,
      caption: e.caption ?? null,
    })),
  };
}

export async function requestTranscribe(
  audioBase64: string,
  audioMimeType: string
): Promise<TranscribeResponse> {
  const res = await fetch(`${API_BASE}/api/transcribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audio_base64: audioBase64,
      audio_mime_type: audioMimeType,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Transcription failed" }));
    throw new ApiError(err.detail || "Transcription failed", res.status);
  }
  return res.json();
}

export async function fetchDemoCases(): Promise<DemoCase[]> {
  const res = await fetch(`${API_BASE}/api/demo-cases`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.cases ?? [];
}

/**
 * Deterministic local pulse heuristic used only when /api/pulse returns HTTP 503
 * (e.g. GEMINI_API_KEY unset in local offline showcase mode).
 */
export function computeLocalPulseFallback(
  turns: TurnClip[],
  evidence: EvidenceItem[]
): PulseResponse {
  let scoreA = 50;
  let scoreB = 50;

  for (const turn of turns) {
    const wordWeight = turn.text
      ? Math.min(10, Math.max(2, Math.round(turn.text.trim().split(/\s+/).length / 6)))
      : Math.min(8, Math.max(3, Math.round(turn.duration_seconds / 4)));
    if (turn.speaker === "party_a") scoreA += wordWeight;
    else scoreB += wordWeight;
  }

  for (const ev of evidence) {
    if (ev.owner === "party_a") scoreA += 7;
    else if (ev.owner === "party_b") scoreB += 7;
    else {
      scoreA += 2;
      scoreB += 2;
    }
  }

  const total = scoreA + scoreB;
  const rawA = total > 0 ? Math.round((scoreA / total) * 100) : 50;
  const party_a_pct = Math.max(25, Math.min(75, rawA));
  const party_b_pct = 100 - party_a_pct;

  if (evidence.length > 0) {
    return {
      party_a_pct,
      party_b_pct,
      reaction:
        "Ooh, receipts on the bench! Kaya is peeking at the exhibits — bang the gavel for the full dual-pass verdict.",
      mood: "peeking",
    };
  }

  const hasA = turns.some((t) => t.speaker === "party_a");
  const hasB = turns.some((t) => t.speaker === "party_b");

  if (hasA && !hasB) {
    return {
      party_a_pct,
      party_b_pct,
      reaction: "Party A came in strong! Waiting to hear Party B's side before Kaya weighs in.",
      mood: "listening",
    };
  }
  if (hasB && !hasA) {
    return {
      party_a_pct,
      party_b_pct,
      reaction: "Party B made their point! Let Party A take the mic next.",
      mood: "listening",
    };
  }

  return {
    party_a_pct,
    party_b_pct,
    reaction:
      Math.abs(party_a_pct - party_b_pct) <= 4
        ? "Neck and neck! Both sides have solid points — ready for the official swapped-order verdict."
        : party_a_pct > party_b_pct
        ? "Scale nudging slightly toward Party A so far — bang the gavel for the objective 4-axis ruling!"
        : "Scale nudging slightly toward Party B so far — bang the gavel for the objective 4-axis ruling!",
    mood: Math.abs(party_a_pct - party_b_pct) >= 12 ? "surprised" : "thinking",
  };
}

export async function requestLivePulse(
  turns: TurnClip[],
  evidence: EvidenceItem[]
): Promise<PulseResponse> {
  const res = await fetch(`${API_BASE}/api/pulse`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(serializePayload(turns, evidence)),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Pulse request failed" }));
    throw new ApiError(err.detail || "Pulse request failed", res.status);
  }
  return res.json();
}

export async function requestLivePulseWithFallback(
  turns: TurnClip[],
  evidence: EvidenceItem[]
): Promise<FallbackResult<PulseResponse>> {
  try {
    const data = await requestLivePulse(turns, evidence);
    return { data, offline: false };
  } catch (err) {
    if (err instanceof ApiError && err.status === 503) {
      return {
        data: computeLocalPulseFallback(turns, evidence),
        offline: true,
      };
    }
    throw err;
  }
}

export async function requestMockVerdict(
  turns: TurnClip[],
  evidence: EvidenceItem[]
): Promise<VerdictResponse> {
  const res = await fetch(`${API_BASE}/api/mock-verdict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(serializePayload(turns, evidence)),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Offline showcase verdict failed" }));
    throw new ApiError(err.detail || "Offline showcase verdict failed", res.status);
  }
  return res.json();
}

export async function fetchMockVerdictByCaseId(caseId = "aircon-war"): Promise<VerdictResponse> {
  const res = await fetch(
    `${API_BASE}/api/mock-verdict?case_id=${encodeURIComponent(caseId)}`
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Mock verdict fetch failed" }));
    throw new ApiError(err.detail || "Mock verdict fetch failed", res.status);
  }
  return res.json();
}

export async function requestVerdict(
  turns: TurnClip[],
  evidence: EvidenceItem[]
): Promise<VerdictResponse> {
  const res = await fetch(`${API_BASE}/api/verdict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(serializePayload(turns, evidence)),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Verdict request failed" }));
    throw new ApiError(err.detail || "Verdict request failed", res.status);
  }
  return res.json();
}

export async function requestVerdictWithFallback(
  turns: TurnClip[],
  evidence: EvidenceItem[]
): Promise<FallbackResult<VerdictResponse>> {
  try {
    const data = await requestVerdict(turns, evidence);
    return { data, offline: false };
  } catch (err) {
    if (err instanceof ApiError && err.status === 503) {
      const mockData = await requestMockVerdict(turns, evidence);
      return { data: mockData, offline: true };
    }
    throw err;
  }
}

export function unmaskNames(text: string, nameA: string, nameB: string): string {
  const safeA = nameA.trim() || "Partner A";
  const safeB = nameB.trim() || "Partner B";
  return text
    .replace(/\bParty A\b/g, safeA)
    .replace(/\bParty B\b/g, safeB);
}
