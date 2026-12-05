from __future__ import annotations

import base64
import struct
import zlib

# Compact 5x7 bitmap font for rendering crisp, legible mock chat exhibits in pure Python stdlib.
_FONT_5X7: dict[str, tuple[str, ...]] = {
    "A": ("01110", "10001", "10001", "11111", "10001", "10001", "10001"),
    "B": ("11110", "10001", "10001", "11110", "10001", "10001", "11110"),
    "C": ("01110", "10001", "10000", "10000", "10000", "10001", "01110"),
    "D": ("11110", "10001", "10001", "10001", "10001", "10001", "11110"),
    "E": ("11111", "10000", "10000", "11110", "10000", "10000", "11111"),
    "F": ("11111", "10000", "10000", "11110", "10000", "10000", "10000"),
    "G": ("01110", "10001", "10000", "10111", "10001", "10001", "01110"),
    "H": ("10001", "10001", "10001", "11111", "10001", "10001", "10001"),
    "I": ("01110", "00100", "00100", "00100", "00100", "00100", "01110"),
    "J": ("00111", "00010", "00010", "00010", "10010", "10010", "01100"),
    "K": ("10001", "10010", "10100", "11000", "10100", "10010", "10001"),
    "L": ("10000", "10000", "10000", "10000", "10000", "10000", "11111"),
    "M": ("10001", "11011", "10101", "10101", "10001", "10001", "10001"),
    "N": ("10001", "11001", "10101", "10011", "10001", "10001", "10001"),
    "O": ("01110", "10001", "10001", "10001", "10001", "10001", "01110"),
    "P": ("11110", "10001", "10001", "11110", "10000", "10000", "10000"),
    "Q": ("01110", "10001", "10001", "10001", "10101", "10010", "01101"),
    "R": ("11110", "10001", "10001", "11110", "10100", "10010", "10001"),
    "S": ("01111", "10000", "10000", "01110", "00001", "00001", "11110"),
    "T": ("11111", "00100", "00100", "00100", "00100", "00100", "00100"),
    "U": ("10001", "10001", "10001", "10001", "10001", "10001", "01110"),
    "V": ("10001", "10001", "10001", "10001", "10001", "01010", "00100"),
    "W": ("10001", "10001", "10001", "10101", "10101", "11011", "10001"),
    "X": ("10001", "10001", "01010", "00100", "01010", "10001", "10001"),
    "Y": ("10001", "10001", "01010", "00100", "00100", "00100", "00100"),
    "Z": ("11111", "00001", "00010", "00100", "01000", "10000", "11111"),
    "0": ("01110", "10011", "10101", "10101", "11001", "10001", "01110"),
    "1": ("00100", "01100", "00100", "00100", "00100", "00100", "01110"),
    "2": ("01110", "10001", "00001", "00110", "01000", "10000", "11111"),
    "3": ("11110", "00001", "00001", "01110", "00001", "00001", "11110"),
    "4": ("00010", "00110", "01010", "10010", "11111", "00010", "00010"),
    "5": ("11111", "10000", "11110", "00001", "00001", "10001", "01110"),
    "6": ("01110", "10000", "11110", "10001", "10001", "10001", "01110"),
    "7": ("11111", "00001", "00010", "00100", "01000", "01000", "01000"),
    "8": ("01110", "10001", "10001", "01110", "10001", "10001", "01110"),
    "9": ("01110", "10001", "10001", "01111", "00001", "00010", "01100"),
    "?": ("01110", "10001", "00001", "00110", "00100", "00000", "00100"),
    "!": ("00100", "00100", "00100", "00100", "00100", "00000", "00100"),
    ":": ("00000", "00100", "00100", "00000", "00100", "00100", "00000"),
    ".": ("00000", "00000", "00000", "00000", "00000", "01100", "01100"),
    "-": ("00000", "00000", "00000", "11111", "00000", "00000", "00000"),
    " ": ("00000", "00000", "00000", "00000", "00000", "00000", "00000"),
}


def _png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)


def _generate_mock_chat_screenshot_png_b64() -> str:
    """Deterministically generate a valid PNG WhatsApp-style chat screenshot using pure Python stdlib."""
    width, height = 340, 210
    bg = (236, 229, 221)  # Classic chat wallpaper
    pixels = bytearray(bg * (width * height))

    def fill_rect(x0: int, y0: int, x1: int, y1: int, rgb: tuple[int, int, int]) -> None:
        r, g, b = rgb
        for y in range(max(0, y0), min(height, y1)):
            row_start = y * width * 3
            for x in range(max(0, x0), min(width, x1)):
                idx = row_start + x * 3
                pixels[idx] = r
                pixels[idx + 1] = g
                pixels[idx + 2] = b

    def draw_text(x: int, y: int, text: str, rgb: tuple[int, int, int], scale: int = 1) -> None:
        cursor = x
        for ch in text.upper():
            glyph = _FONT_5X7.get(ch, _FONT_5X7[" "])
            for row_i, row in enumerate(glyph):
                for col_i, bit in enumerate(row):
                    if bit == "1":
                        fill_rect(
                            cursor + col_i * scale,
                            y + row_i * scale,
                            cursor + (col_i + 1) * scale,
                            y + (row_i + 1) * scale,
                            rgb,
                        )
            cursor += 6 * scale

    # Top WhatsApp-style header bar
    fill_rect(0, 0, width, 34, (7, 94, 84))
    fill_rect(12, 7, 32, 27, (18, 179, 164))
    draw_text(19, 13, "S", (255, 255, 255), scale=1)
    draw_text(42, 10, "SAM  -  WED CHAT", (255, 255, 255), scale=1)
    draw_text(42, 21, "KAI PHONE EXHIBIT", (195, 238, 228), scale=1)

    # Date pill
    fill_rect(118, 44, 222, 60, (214, 226, 232))
    draw_text(130, 49, "WED 8:14 PM", (68, 84, 92), scale=1)

    # Incoming bubble (left, Party A / Sam)
    fill_rect(14, 72, 252, 122, (23, 20, 13))
    fill_rect(16, 74, 250, 120, (255, 255, 255))
    draw_text(26, 84, "RAMEN ON FRIDAY NIGHT?", (23, 20, 13), scale=1)
    draw_text(26, 100, "ARE WE STILL GOING?", (65, 65, 65), scale=1)
    draw_text(204, 109, "8:14 PM", (125, 125, 125), scale=1)

    # Outgoing bubble (right, Party B / Kai)
    fill_rect(122, 134, 326, 184, (23, 20, 13))
    fill_rect(124, 136, 324, 182, (220, 248, 198))
    draw_text(136, 146, "SOUNDS GOOD!", (23, 20, 13), scale=1)
    draw_text(136, 162, "SEE YOU FRIDAY", (55, 85, 55), scale=1)
    draw_text(266, 171, "8:16 PM", (88, 125, 95), scale=1)

    # Subtle bottom bar
    fill_rect(0, 196, width, height, (240, 236, 228))
    draw_text(14, 200, "EXHIBIT #0: NO BOOKING ASSIGNED", (105, 95, 85), scale=1)

    raw_rows = bytearray()
    stride = width * 3
    for y in range(height):
        raw_rows.append(0)  # Filter type 0 (None)
        start = y * stride
        raw_rows.extend(pixels[start : start + stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", zlib.compress(bytes(raw_rows), level=6))
        + _png_chunk(b"IEND", b"")
    )
    return base64.b64encode(png_bytes).decode("ascii")


DINNER_CHAT_EXHIBIT_PNG_B64 = _generate_mock_chat_screenshot_png_b64()

DEMO_CASES = [
    {
        "id": "aircon-war",
        "title": "The 22°C Aircon War",
        "badge": "Preference",
        "dispute_type": "preference",
        "language": "English",
        "partner_a_name": "Alex",
        "partner_b_name": "Jamie",
        "turns": [
            {
                "speaker": "party_a",
                "text": "Every night I wake up sweating because Jamie sets the aircon to 26 degrees! I literally cannot sleep unless it's 22 degrees, and I already work a long shift.",
                "duration_seconds": 12.0,
            },
            {
                "speaker": "party_b",
                "text": "22 degrees is a literal freezer—I have to wear a hoodie to bed and my nose gets blocked every morning! Plus our electricity bill jumped 40 dollars last month.",
                "duration_seconds": 13.0,
            },
            {
                "speaker": "party_a",
                "text": "Okay fine, maybe 22 is cold, but you can always add a blanket—I can't peel off my skin!",
                "duration_seconds": 8.0,
            },
        ],
        "evidence": [],
    },
    {
        "id": "dinner-booking",
        "title": "Who Forgot to Book Dinner?",
        "badge": "Factual + Evidence",
        "dispute_type": "factual",
        "language": "English",
        "partner_a_name": "Sam",
        "partner_b_name": "Kai",
        "turns": [
            {
                "speaker": "party_a",
                "text": "We waited 45 minutes outside the ramen shop because Kai never made the reservation. I clearly asked on Wednesday if we were going on Friday night!",
                "duration_seconds": 11.0,
            },
            {
                "speaker": "party_b",
                "text": "Wait, you asked if we were going, and I said 'sounds good'—nobody actually said I was the one booking it! And you were the one who picked the restaurant.",
                "duration_seconds": 12.0,
            },
        ],
        "evidence": [
            {
                "image_base64": DINNER_CHAT_EXHIBIT_PNG_B64,
                "mime_type": "image/png",
                "owner": "party_b",
                "caption": "Wednesday night chat screenshot from Kai's phone",
            }
        ],
    },
    {
        "id": "singlish-chores",
        "title": "Weekend Chores & Kopi Run",
        "badge": "Mixed • Singlish",
        "dispute_type": "mixed",
        "language": "Singlish / Mandarin",
        "partner_a_name": "Wei Ming",
        "partner_b_name": "Priya",
        "turns": [
            {
                "speaker": "party_a",
                "text": "Aiyo, every Saturday morning I wake up early to buy kopi peng and kaya toast for both of us leh! 我每次都有买早餐, then I just want to rest 30 minutes before mopping the floor lah.",
                "duration_seconds": 13.0,
            },
            {
                "speaker": "party_b",
                "text": "I really appreciate the kopi run, seriously! But last weekend your '30 minutes' became 2 hours of gaming until lunch, so I ended up doing the laundry and sweeping everything myself lor.",
                "duration_seconds": 14.0,
            },
            {
                "speaker": "party_a",
                "text": "Okay lah, last week I lost track of time, my bad. What if we set a timer after breakfast and split mop + laundry together?",
                "duration_seconds": 9.0,
            },
        ],
        "evidence": [],
    },
]
