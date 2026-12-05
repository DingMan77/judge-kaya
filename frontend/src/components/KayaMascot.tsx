"use client";

import type { KayaMood } from "@/types/kaya";

interface KayaMascotProps {
  mood?: KayaMood;
  size?: number;
}

export function KayaMascot({ mood = "idle", size = 86 }: KayaMascotProps) {
  const isGavel = mood === "gavel";
  const isThinking = mood === "thinking";
  const isSurprised = mood === "surprised";
  const isPeeking = mood === "peeking";
  const isListening = mood === "listening";

  const pupilOffsetX = isPeeking ? 2.4 : 0;
  const pupilOffsetY = isThinking ? -1.8 : 0;

  return (
    <div
      className="relative inline-flex items-center justify-center select-none shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Judge Kaya mascot (${mood})`}
    >
      <svg viewBox="0 0 120 120" className="w-full h-full overflow-visible">
        {/* Flat mustard badge circle with black outline */}
        <circle cx="60" cy="62" r="48" fill="#ffc531" stroke="#17140d" strokeWidth="3.5" />

        {/* Listening soundwave arcs on left side */}
        {isListening && (
          <g stroke="#17140d" strokeWidth="2.8" fill="none" strokeLinecap="round">
            <path d="M10 54 Q6 62 10 70" />
            <path d="M5 49 Q-1 62 5 75" stroke="#ff5b57" />
          </g>
        )}

        {/* Thinking dots above head */}
        {isThinking && (
          <g>
            <circle cx="96" cy="22" r="4.5" fill="#ffffff" stroke="#17140d" strokeWidth="2.5" />
            <circle cx="106" cy="13" r="6" fill="#ffffff" stroke="#17140d" strokeWidth="2.5" />
          </g>
        )}

        {/* Judge wig puffs */}
        <circle cx="38" cy="29" r="9.5" fill="#ffffff" stroke="#17140d" strokeWidth="3" />
        <circle cx="52" cy="23" r="11" fill="#ffffff" stroke="#17140d" strokeWidth="3" />
        <circle cx="68" cy="23" r="11" fill="#ffffff" stroke="#17140d" strokeWidth="3" />
        <circle cx="82" cy="29" r="9.5" fill="#ffffff" stroke="#17140d" strokeWidth="3" />

        {/* Toasted bread crust body */}
        <rect
          x="26"
          y="32"
          width="68"
          height="65"
          rx="16"
          fill="#ff5b57"
          stroke="#17140d"
          strokeWidth="3.5"
        />
        {/* Inner cream toast face */}
        <rect
          x="33"
          y="39"
          width="54"
          height="51"
          rx="11"
          fill="#f5efe2"
          stroke="#17140d"
          strokeWidth="2.5"
        />
        {/* Teal kaya wave */}
        <path
          d="M33 52 C43 46, 52 56, 61 50 C71 44, 79 54, 87 49 L87 44 C87 41, 84 39, 80 39 L40 39 C36 39, 33 41, 33 45 Z"
          fill="#12b3a4"
          stroke="#17140d"
          strokeWidth="2.2"
        />
        {/* Mustard butter pat */}
        <rect
          x="52"
          y="41"
          width="16"
          height="9"
          rx="2.5"
          fill="#ffc531"
          stroke="#17140d"
          strokeWidth="2.2"
        />

        {/* Expressive eyebrows for thinking / surprised */}
        {isThinking && (
          <g stroke="#17140d" strokeWidth="2.5" strokeLinecap="round">
            <line x1="40" y1="54" x2="52" y2="55.5" />
            <line x1="68" y1="55.5" x2="80" y2="53" />
          </g>
        )}

        {/* Expressive judge eyebrows */}
        {mood === "thinking" ? (
          <>
            <path d="M39 54 Q47 50 54 55" fill="none" stroke="#17140d" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M66 52 Q73 46 81 51" fill="none" stroke="#17140d" strokeWidth="2.6" strokeLinecap="round" />
          </>
        ) : isSurprised ? (
          <>
            <path d="M39 49 Q47 44 54 49" fill="none" stroke="#17140d" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M66 49 Q73 44 81 49" fill="none" stroke="#17140d" strokeWidth="2.6" strokeLinecap="round" />
          </>
        ) : mood === "gavel" ? (
          <>
            <path d="M39 52 L54 55" stroke="#17140d" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M81 52 L66 55" stroke="#17140d" strokeWidth="2.8" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M40 53 Q47 50 53 53" fill="none" stroke="#17140d" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M67 53 Q73 50 80 53" fill="none" stroke="#17140d" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}

        {/* Thick black round judge glasses */}
        <circle cx="47" cy="65" r="8.5" fill="#ffffff" stroke="#17140d" strokeWidth="3" />
        <circle cx="73" cy="65" r="8.5" fill="#ffffff" stroke="#17140d" strokeWidth="3" />
        <line x1="55.5" y1="65" x2="64.5" y2="65" stroke="#17140d" strokeWidth="3" />

        {/* Eyes */}
        <circle
          cx={47 + pupilOffsetX}
          cy={65 + pupilOffsetY}
          r={isSurprised ? 3.8 : 2.8}
          fill="#17140d"
        />
        <circle
          cx={73 + pupilOffsetX}
          cy={65 + pupilOffsetY}
          r={isSurprised ? 3.8 : 2.8}
          fill="#17140d"
        />

        {/* Rosy coral cheeks */}
        <circle cx="38" cy="75" r="3.5" fill="#ff5b57" />
        <circle cx="82" cy="75" r="3.5" fill="#ff5b57" />

        {/* Mouth */}
        {isSurprised ? (
          <circle cx="60" cy="78" r="3.8" fill="#17140d" />
        ) : isThinking ? (
          <line
            x1="54"
            y1="78"
            x2="66"
            y2="76.5"
            stroke="#17140d"
            strokeWidth="3"
            strokeLinecap="round"
          />
        ) : isPeeking ? (
          <path
            d="M55 77 Q60 80 65 75"
            fill="none"
            stroke="#17140d"
            strokeWidth="3"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M54 76 Q60 82 66 76"
            fill="none"
            stroke="#17140d"
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}

        {/* Violet mini gavel */}
        <g className={isGavel || isThinking ? "animate-gavel" : ""}>
          <line
            x1="89"
            y1="86"
            x2="104"
            y2="68"
            stroke="#17140d"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <rect
            x="96"
            y="57"
            width="16"
            height="10"
            rx="3"
            transform="rotate(38 104 62)"
            fill="#6b5be6"
            stroke="#17140d"
            strokeWidth="3"
          />
        </g>
      </svg>
    </div>
  );
}
