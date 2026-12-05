"use client";

export function MemphisConfetti() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      {/* 1. Coral triangle (top-left, clear of nav) */}
      <svg
        viewBox="0 0 64 64"
        className="w-12 h-12 sm:w-14 sm:h-14 absolute top-24 left-[2%] anim-drift"
      >
        <polygon
          points="32,6 58,54 6,54"
          fill="#ff5b57"
          stroke="#17140d"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
      </svg>

      {/* 2. Teal quarter-arc (top-center-left) */}
      <svg
        viewBox="0 0 64 64"
        className="w-12 h-12 sm:w-14 sm:h-14 absolute top-16 left-[42%] anim-bob"
      >
        <path
          d="M12 52 A40 40 0 0 1 52 12 L52 52 Z"
          fill="#12b3a4"
          stroke="#17140d"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
      </svg>

      {/* 3. Mustard dotted-ring circle (top-right, clear of nav) */}
      <svg
        viewBox="0 0 72 72"
        className="w-14 h-14 sm:w-16 sm:h-16 absolute top-24 right-[2%] anim-spin"
      >
        <circle
          cx="36"
          cy="36"
          r="24"
          fill="#ffc531"
          stroke="#17140d"
          strokeWidth="4.5"
          strokeDasharray="8 6"
        />
        <circle cx="36" cy="36" r="8" fill="#f5efe2" stroke="#17140d" strokeWidth="4" />
      </svg>

      {/* 4. Violet spinning plus-sign (mid-left) */}
      <svg
        viewBox="0 0 64 64"
        className="w-11 h-11 sm:w-13 sm:h-13 absolute top-[44%] left-[2%] anim-spin"
      >
        <path
          d="M24 8 H40 V24 H56 V40 H40 V56 H24 V40 H8 V24 H24 Z"
          fill="#6b5be6"
          stroke="#17140d"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
      </svg>

      {/* 5. Black squiggle 'bacteria' line (mid-center) */}
      <svg
        viewBox="0 0 100 32"
        className="w-20 h-8 absolute top-[54%] left-[47%] anim-sway"
      >
        <path
          d="M6 18 C18 4, 30 30, 44 16 C58 2, 70 28, 94 14"
          fill="none"
          stroke="#17140d"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
      </svg>

      {/* 6. Mustard half-circle (bottom-left) */}
      <svg
        viewBox="0 0 72 44"
        className="w-14 h-9 absolute bottom-10 left-[12%] anim-drift"
      >
        <path
          d="M8 38 A28 28 0 0 1 64 38 Z"
          fill="#ffc531"
          stroke="#17140d"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
      </svg>

      {/* 7. Small solid teal dot (mid-right) */}
      <svg
        viewBox="0 0 36 36"
        className="w-7 h-7 absolute top-[34%] right-[3%] anim-bob"
      >
        <circle cx="18" cy="18" r="12" fill="#12b3a4" stroke="#17140d" strokeWidth="4" />
      </svg>

      {/* 8. Sky-blue zigzag (bottom-center-right) */}
      <svg
        viewBox="0 0 96 36"
        className="w-20 h-8 absolute bottom-12 right-[32%] anim-bob"
      >
        <polyline
          points="6,28 24,8 42,28 60,8 78,28 90,14"
          fill="none"
          stroke="#17140d"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points="6,28 24,8 42,28 60,8 78,28 90,14"
          fill="none"
          stroke="#3aa0ff"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* 9. Coral striped circle (bottom-right) */}
      <svg
        viewBox="0 0 72 72"
        className="w-14 h-14 sm:w-16 sm:h-16 absolute bottom-8 right-[4%] anim-spin"
      >
        <defs>
          <pattern id="coralStripes" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#ff5b57" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#17140d" strokeWidth="3.5" />
          </pattern>
        </defs>
        <circle
          cx="36"
          cy="36"
          r="26"
          fill="url(#coralStripes)"
          stroke="#17140d"
          strokeWidth="4.5"
        />
      </svg>
    </div>
  );
}
