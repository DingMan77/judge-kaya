"use client";

import { useEffect, useRef, useState } from "react";
import { Keyboard, Mic, RotateCcw, Square, Volume2, X } from "lucide-react";
import { requestTranscribe } from "@/lib/api";
import { playRecordClick } from "@/lib/sound";
import type { SpeakerId, TurnClip } from "@/types/kaya";

const MAX_SECONDS_PER_PERSON = 90;

interface DebateClockProps {
  nameA: string;
  nameB: string;
  onNameAChange: (val: string) => void;
  onNameBChange: (val: string) => void;
  turns: TurnClip[];
  onAddTurn: (clip: TurnClip) => void;
  onRemoveTurn: (id: string) => void;
  onClearCase?: () => void;
  onRecordingChange?: (speaker: SpeakerId | null) => void;
  disabled?: boolean;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const b64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(b64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function DebateClock({
  nameA,
  nameB,
  onNameAChange,
  onNameBChange,
  turns,
  onAddTurn,
  onRemoveTurn,
  onClearCase,
  onRecordingChange,
  disabled = false,
}: DebateClockProps) {
  const [recordingSpeaker, setRecordingSpeaker] = useState<SpeakerId | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [openTextFor, setOpenTextFor] = useState<SpeakerId | null>(null);
  const [draftText, setDraftText] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);

  const usedA = turns
    .filter((t) => t.speaker === "party_a")
    .reduce((acc, t) => acc + t.duration_seconds, 0);
  const usedB = turns
    .filter((t) => t.speaker === "party_b")
    .reduce((acc, t) => acc + t.duration_seconds, 0);

  const remainingFor = (speaker: SpeakerId) => {
    const used = speaker === "party_a" ? usedA : usedB;
    const active = recordingSpeaker === speaker ? elapsedSec : 0;
    return Math.max(0, Math.round(MAX_SECONDS_PER_PERSON - used - active));
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const stopRecording = () => {
    playRecordClick(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const startRecording = async (speaker: SpeakerId) => {
    if (disabled) return;
    if (recordingSpeaker === speaker) {
      stopRecording();
      return;
    }
    if (recordingSpeaker && recordingSpeaker !== speaker) {
      stopRecording();
    }
    if (remainingFor(speaker) <= 1) {
      setMicError(
        `${speaker === "party_a" ? nameA || "Partner A" : nameB || "Partner B"} used the 90s time budget!`
      );
      return;
    }

    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      startTimeRef.current = Date.now();
      setElapsedSec(0);
      setRecordingSpeaker(speaker);
      playRecordClick(true);
      onRecordingChange?.(speaker);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const duration = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const mimeType = recorder.mimeType.split(";")[0] || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setRecordingSpeaker(null);
        setElapsedSec(0);
        onRecordingChange?.(null);

        if (blob.size > 0) {
          const b64 = await blobToBase64(blob);
          const audioUrl = URL.createObjectURL(blob);
          let transcript = "";
          let isSilent = false;
          try {
            const tr = await requestTranscribe(b64, mimeType);
            transcript = tr.transcript || "";
            isSilent = tr.is_silent || !transcript;
            if (isSilent) {
              setMicError("No speech detected on that clip — play it back below to check your mic, or speak louder.");
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Transcription failed";
            setMicError(`Could not transcribe clip: ${msg}`);
          }
          onAddTurn({
            id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            speaker,
            text: transcript || undefined,
            audio_base64: b64,
            audio_mime_type: mimeType,
            audio_url: audioUrl,
            is_silent: isSilent,
            duration_seconds: duration,
          });
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();

      const maxAllowed = remainingFor(speaker);
      timerRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsedSec(secs);
        if (secs >= maxAllowed) {
          stopRecording();
        }
      }, 250);
    } catch {
      setMicError("Microphone permission denied or unavailable. Use 'Type instead' below!");
      setRecordingSpeaker(null);
      onRecordingChange?.(null);
    }
  };

  const handleAddTextTurn = (speaker: SpeakerId) => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    playRecordClick(true);
    onAddTurn({
      id: `text-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      speaker,
      text: trimmed,
      duration_seconds: Math.max(3, Math.min(20, Math.round(trimmed.split(/\s+/).length / 2.5))),
    });
    setDraftText("");
    setOpenTextFor(null);
  };

  const renderSpeakerCard = (
    speaker: SpeakerId,
    name: string,
    onNameChange: (v: string) => void,
    placeholder: string
  ) => {
    const isA = speaker === "party_a";
    const isRec = recordingSpeaker === speaker;
    const remaining = remainingFor(speaker);
    const pctLeft = Math.round((remaining / MAX_SECONDS_PER_PERSON) * 100);
    const speakerTurns = turns.filter((t) => t.speaker === speaker);

    return (
      <div className="memphis-card rounded-[22px] p-4 sm:p-5 relative overflow-hidden">
        {/* Accent top bar */}
        <div
          className={`h-2 -mx-5 -mt-5 mb-4 border-b-[3px] border-[#17140d] ${
            isA ? "bg-[#ff5b57]" : "bg-[#12b3a4]"
          }`}
        />

        <div className="flex items-center justify-between gap-2 mb-3">
          <input
            type="text"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder={placeholder}
            maxLength={24}
            disabled={disabled}
            aria-label={`${placeholder} name`}
            className="w-full bg-[#f5efe2] border-[2.5px] border-[#17140d] rounded-xl px-3 py-1.5 text-sm font-bold text-[#17140d] placeholder:text-[#706757] focus:outline-none focus:bg-white"
          />
          <span className="shrink-0 text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#ffc531] text-[#17140d] border-[2.5px] border-[#17140d]">
            {remaining}s left
          </span>
        </div>

        {/* Budget bar */}
        <div className="h-3 w-full rounded-full bg-[#f5efe2] border-2 border-[#17140d] overflow-hidden mb-4">
          <div
            className={`h-full transition-all duration-300 ${isA ? "bg-[#ff5b57]" : "bg-[#12b3a4]"}`}
            style={{ width: `${pctLeft}%` }}
          />
        </div>

        {/* Tactile Memphis Tap-to-Speak button */}
        <button
          type="button"
          onClick={() => startRecording(speaker)}
          disabled={disabled || (remaining <= 0 && !isRec)}
          className={`memphis-btn-sm w-full py-3.5 px-4 rounded-[14px] font-display font-extrabold text-base text-white flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 ${
            isRec ? "bg-[#17140d]" : isA ? "bg-[#ff5b57]" : "bg-[#12b3a4]"
          }`}
        >
          {isRec ? (
            <>
              <Square className="w-5 h-5 fill-current text-[#ffc531]" />
              <span>Stop ({elapsedSec}s)</span>
            </>
          ) : (
            <>
              <Mic className="w-5 h-5" />
              <span>Tap to Speak</span>
            </>
          )}
        </button>

        <div className="mt-3 flex items-center justify-between text-xs font-bold text-[#4a4337]">
          <span>
            {speakerTurns.length} {speakerTurns.length === 1 ? "turn" : "turns"} recorded
          </span>
          <button
            type="button"
            onClick={() => {
              setOpenTextFor(openTextFor === speaker ? null : speaker);
              setDraftText("");
            }}
            disabled={disabled}
            className="inline-flex items-center gap-1 hover:text-[#ff5b57] underline underline-offset-2 cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" />
            Type instead
          </button>
        </div>

        {openTextFor === speaker && (
          <div className="mt-3 space-y-2">
            <textarea
              rows={2}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  handleAddTextTurn(speaker);
                }
              }}
              placeholder={`Type ${name || placeholder}'s side (any language works)...`}
              className="w-full rounded-xl bg-[#f5efe2] border-[2.5px] border-[#17140d] p-2.5 text-sm text-[#17140d] focus:outline-none focus:bg-white"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#5c5446]">
                Cmd/Ctrl + Enter to submit
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOpenTextFor(null)}
                  className="px-3 py-1 text-xs font-bold text-[#4a4337] hover:text-[#17140d] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleAddTextTurn(speaker)}
                  className={`memphis-btn-sm px-4 py-1.5 rounded-xl text-xs font-extrabold text-white cursor-pointer ${
                    isA ? "bg-[#ff5b57]" : "bg-[#12b3a4]"
                  }`}
                >
                  Add Turn
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {renderSpeakerCard("party_a", nameA, onNameAChange, "Partner A")}
        {renderSpeakerCard("party_b", nameB, onNameBChange, "Partner B")}
      </div>

      {micError && (
        <p className="text-xs font-bold text-[#17140d] bg-[#ffc531] border-[3px] border-[#17140d] shadow-[4px_4px_0_#17140d] rounded-2xl px-4 py-2.5">
          {micError}
        </p>
      )}

      {turns.length > 0 && (
        <div className="memphis-card-sm rounded-[20px] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#6b5be6]">
              Session Timeline ({turns.length})
            </p>
            {onClearCase && (
              <button
                type="button"
                onClick={() => {
                  playRecordClick(false);
                  onClearCase();
                }}
                disabled={disabled}
                className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#f5efe2] text-[#17140d] border-2 border-[#17140d] hover:bg-[#ff5b57] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear Case</span>
              </button>
            )}
          </div>
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {turns.map((turn, idx) => {
              const isA = turn.speaker === "party_a";
              const label = isA ? nameA || "Partner A" : nameB || "Partner B";
              return (
                <div
                  key={turn.id}
                  className="flex items-start justify-between gap-2 text-xs rounded-xl px-3 py-2.5 bg-[#f5efe2] border-2 border-[#17140d]"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className={`shrink-0 font-extrabold px-2.5 py-0.5 rounded-full border-2 border-[#17140d] text-white ${
                        isA ? "bg-[#ff5b57]" : "bg-[#12b3a4]"
                      }`}
                    >
                      #{idx + 1} {label}
                    </span>
                    {turn.audio_base64 ? (
                      <span className="inline-flex items-center gap-1 text-[#17140d] font-bold pt-0.5">
                        <Volume2 className="w-3.5 h-3.5 text-[#6b5be6]" />
                        Voice clip ({turn.duration_seconds}s)
                      </span>
                    ) : (
                      <span className="text-[#17140d] font-medium leading-relaxed break-words pt-0.5">
                        {turn.text}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveTurn(turn.id)}
                    disabled={disabled}
                    aria-label="Remove turn"
                    title="Remove turn"
                    className="shrink-0 w-6 h-6 rounded-lg border-2 border-[#17140d] bg-white text-[#17140d] hover:bg-[#ff5b57] hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5 stroke-[2.8]" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
