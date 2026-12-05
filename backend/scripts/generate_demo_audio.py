"""Generate crisp spoken WAV clips for the Judge Kaya Step-by-Step Stage Showdown demo using Gemini 3.8 TTS."""
from __future__ import annotations

import base64
import os
from pathlib import Path

from dotenv import load_dotenv
from google import genai

ROOT = Path(__file__).resolve().parents[2]
STATIC_DIR = ROOT / "backend" / "app" / "static"
FRONTEND_DEMO_DIR = ROOT / "frontend" / "public" / "demo"

load_dotenv(ROOT / ".env")

CLIPS = [
    {
        "filename": "demo_step1_maya.wav",
        "voice": "Kore",
        "style": "playfully exasperated young woman making her case warmly to a mediator, natural conversational pace",
        "text": (
            "Okay Judge Kaya, hear me out! We waited forty-five minutes in the rain outside the ramen shop "
            "because Leo forgot to book our table! I literally texted him on Wednesday night to lock it in!"
        ),
    },
    {
        "filename": "demo_step2_leo.wav",
        "voice": "Puck",
        "style": "playfully defensive young man with a light chuckle, quick natural conversational pace",
        "text": (
            "Whoa, hold on! You asked if we wanted ramen on Friday, and I said sounds good! "
            "Nobody actually said I was the one making the reservation, and you were the one who picked the restaurant!"
        ),
    },
    {
        "filename": "demo_step3_maya.wav",
        "voice": "Kore",
        "style": "triumphant, playful, slightly teasing young woman dropping proof on the table",
        "text": (
            "Oh really? Exhibit A, Your Honor! Look at our WhatsApp chat from Wednesday at 8:14 PM. "
            "You literally wrote, I'll book 7:30 PM lah, don't worry!"
        ),
    },
]


def main() -> None:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise SystemExit("GEMINI_API_KEY not found in .env")

    STATIC_DIR.mkdir(parents=True, exist_ok=True)
    FRONTEND_DEMO_DIR.mkdir(parents=True, exist_ok=True)

    client = genai.Client(api_key=api_key, http_options={"api_version": "v1beta"})

    for clip in CLIPS:
        print(f"Generating {clip['filename']} ({clip['voice']})...")
        interaction = client.interactions.create(
            model="gemini-3.8-flash-tts",
            input=[
                {
                    "type": "user_input",
                    "content": [
                        {
                            "type": "text",
                            "text": clip["text"],
                            "annotations": [
                                {
                                    "type": "speech_metadata",
                                    "style": clip["style"],
                                }
                            ],
                        }
                    ],
                }
            ],
            response_format={"type": "audio"},
            generation_config={"speech_config": [{"voice": clip["voice"]}]},
            store=False,
        )
        if not interaction.output_audio or not interaction.output_audio.data:
            raise RuntimeError(f"No audio returned for {clip['filename']}")

        wav_bytes = base64.b64decode(interaction.output_audio.data)
        out_backend = STATIC_DIR / clip["filename"]
        out_frontend = FRONTEND_DEMO_DIR / clip["filename"]
        out_backend.write_bytes(wav_bytes)
        out_frontend.write_bytes(wav_bytes)
        print(f"  Saved {out_backend.name} ({len(wav_bytes) // 1024} KB)")

    print("All demo audio clips generated successfully!")


if __name__ == "__main__":
    main()
