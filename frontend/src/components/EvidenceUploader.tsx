"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, ZoomIn, X } from "lucide-react";
import type { EvidenceItem, EvidenceOwner } from "@/types/kaya";

interface EvidenceUploaderProps {
  nameA: string;
  nameB: string;
  evidence: EvidenceItem[];
  onAddEvidence: (items: EvidenceItem[]) => void;
  onUpdateOwner: (id: string, owner: EvidenceOwner) => void;
  onRemoveEvidence: (id: string) => void;
  disabled?: boolean;
}

const MAX_EVIDENCE = 3;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function EvidenceUploader({
  nameA,
  nameB,
  evidence,
  onAddEvidence,
  onUpdateOwner,
  onRemoveEvidence,
  disabled = false,
}: EvidenceUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [lightboxItem, setLightboxItem] = useState<EvidenceItem | null>(null);
  const labelA = nameA.trim() || "Partner A";
  const labelB = nameB.trim() || "Partner B";
  const isFull = evidence.length >= MAX_EVIDENCE;

  useEffect(() => {
    if (!lightboxItem) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxItem(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxItem]);

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    const remaining = MAX_EVIDENCE - evidence.length;
    if (remaining <= 0) return;

    const selected = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, remaining);

    const added: EvidenceItem[] = [];
    for (let i = 0; i < selected.length; i++) {
      const file = selected[i];
      const dataUrl = await readFileAsDataUrl(file);
      const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      added.push({
        id: `ev-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        preview_url: dataUrl,
        image_base64: b64,
        mime_type: file.type || "image/png",
        owner: "neutral",
      });
    }

    if (added.length > 0) {
      onAddEvidence(added);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const getOwnerBadge = (owner: EvidenceOwner) => {
    if (owner === "party_a") return { label: `${labelA}'s phone`, cls: "bg-[#ff5b57] text-white" };
    if (owner === "party_b") return { label: `${labelB}'s phone`, cls: "bg-[#12b3a4] text-white" };
    return { label: "Neutral", cls: "bg-[#6b5be6] text-white" };
  };

  const activeLightboxItem = lightboxItem
    ? evidence.find((e) => e.id === lightboxItem.id) ?? lightboxItem
    : null;

  return (
    <div className="memphis-card rounded-[22px] p-4 sm:p-5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-extrabold text-[#17140d]">
            Evidence Exhibits (Optional: {evidence.length}/{MAX_EVIDENCE})
          </h3>
          <p className="text-xs sm:text-sm text-[#4a4337]">
            Drop chat screenshots, receipts, or bookings. Tag whose phone took it so Kaya maps bubbles fairly without reading names.
          </p>
        </div>
        {isFull ? (
          <span className="shrink-0 inline-flex items-center px-3.5 py-2 rounded-[14px] bg-[#f5efe2] text-[#4a4337] border-[2.5px] border-[#17140d] text-xs font-extrabold">
            3/3 Exhibits Added
          </span>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled}
            className="memphis-btn-sm shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-[#ffc531] text-[#17140d] text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            <ImagePlus className="w-4 h-4" />
            Add Exhibit
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {evidence.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {evidence.map((item, idx) => (
            <div
              key={item.id}
              className="relative rounded-2xl border-[2.5px] border-[#17140d] bg-[#f5efe2] p-2.5 space-y-2 shadow-[4px_4px_0_#17140d]"
            >
              <button
                type="button"
                onClick={() => onRemoveEvidence(item.id)}
                disabled={disabled}
                aria-label="Remove exhibit"
                className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-[#17140d] text-white flex items-center justify-center hover:bg-[#ff5b57] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxItem(item)}
                aria-label={`Zoom Exhibit ${idx + 1}`}
                className="group relative block w-full overflow-hidden rounded-xl border-2 border-[#17140d] bg-white cursor-zoom-in"
              >
                <img
                  src={item.preview_url}
                  alt={item.caption || `Exhibit ${idx + 1}`}
                  className="w-full h-28 object-cover transition-transform duration-200 group-hover:scale-105"
                />
                <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#17140d]/85 text-white text-[10px] font-extrabold">
                  <ZoomIn className="w-3 h-3 text-[#ffc531]" />
                  <span>Zoom</span>
                </span>
              </button>
              {item.caption && (
                <p className="text-[11px] font-bold text-[#3e382d] leading-snug line-clamp-2">
                  {item.caption}
                </p>
              )}
              <div className="space-y-1">
                <p className="text-[11px] font-extrabold text-[#17140d]">Whose screenshot?</p>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: "party_a", label: `${labelA}'s phone` },
                      { id: "party_b", label: `${labelB}'s phone` },
                      { id: "neutral", label: "Neutral" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateOwner(item.id, opt.id)}
                      disabled={disabled}
                      className={`text-[11px] font-bold px-2 py-1 rounded-lg border-2 border-[#17140d] cursor-pointer ${
                        item.owner === opt.id
                          ? opt.id === "party_a"
                            ? "bg-[#ff5b57] text-white"
                            : opt.id === "party_b"
                            ? "bg-[#12b3a4] text-white"
                            : "bg-[#6b5be6] text-white"
                          : "bg-white text-[#17140d] hover:bg-[#ffc531]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Click-to-Zoom Exhibit Lightbox Modal */}
      {activeLightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Exhibit full-size preview"
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-[#17140d]/75 p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="memphis-card w-full max-w-2xl rounded-[22px] overflow-hidden bg-white"
          >
            <div className="bg-[#f5efe2] border-b-[3px] border-[#17140d] px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`shrink-0 text-xs font-extrabold px-2.5 py-0.5 rounded-full border-2 border-[#17140d] ${
                    getOwnerBadge(activeLightboxItem.owner).cls
                  }`}
                >
                  {getOwnerBadge(activeLightboxItem.owner).label}
                </span>
                <span className="text-xs font-extrabold text-[#17140d] truncate">
                  {activeLightboxItem.caption || "Uploaded Evidence Exhibit"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="Close exhibit preview"
                className="memphis-btn-sm p-1.5 rounded-xl bg-white text-[#17140d] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#f5efe2] flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={activeLightboxItem.preview_url}
                alt={activeLightboxItem.caption || "Full-size evidence exhibit"}
                className="max-w-full max-h-[68vh] object-contain rounded-xl border-[3px] border-[#17140d] bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
