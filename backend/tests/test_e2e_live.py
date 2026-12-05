from __future__ import annotations

"""Live HTTP E2E tests against the running FastAPI server.

By default this checks `JUDGE_KAYA_LIVE_URL` (or `KAYA_LIVE_URL`, defaulting to
`http://127.0.0.1:8000`). Once the user restarts the local server on port 8000,
`JUDGE_KAYA_LIVE_URL=http://127.0.0.1:8000` hits it directly.

If port 8000 is unreachable in a sandboxed test runner or is an external
pre-session process still serving stale pre-M1 Python code (e.g. only 2 demo
cases), the fixture automatically boots an ephemeral in-process live `uvicorn`
TCP server on a free localhost port so every test still exercises real HTTP
networking against the current Next-Gen backend and cleanly shuts down on exit.
"""

import base64
import os
import socket
import threading
import time
from collections.abc import Iterator

import httpx
import pytest
import uvicorn

from app.main import app

DEFAULT_LIVE_URL = os.getenv("JUDGE_KAYA_LIVE_URL") or os.getenv("KAYA_LIVE_URL") or "http://127.0.0.1:8000"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
TINY_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)
FAKE_AUDIO_B64 = base64.b64encode(b"live-e2e-audio").decode("ascii")


def _is_nextgen_server_live(base_url: str) -> bool:
    try:
        with httpx.Client(base_url=base_url, timeout=2.0) as http:
            r_health = http.get("/api/health")
            if r_health.status_code != 200:
                return False
            r_cases = http.get("/api/demo-cases")
            if r_cases.status_code != 200:
                return False
            cases = r_cases.json().get("cases", [])
            return len(cases) >= 3
    except Exception:
        return False


def _pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


@pytest.fixture(scope="module")
def live_base_url() -> Iterator[str]:
    if _is_nextgen_server_live(DEFAULT_LIVE_URL):
        yield DEFAULT_LIVE_URL
        return

    port = _pick_free_port()
    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    url = f"http://127.0.0.1:{port}"
    deadline = time.monotonic() + 10.0
    while time.monotonic() < deadline:
        try:
            if httpx.get(f"{url}/api/health", timeout=0.5).status_code == 200:
                break
        except Exception:
            pass
        time.sleep(0.1)
    else:
        server.should_exit = True
        thread.join(timeout=3)
        pytest.fail("Ephemeral live uvicorn server failed to start within 10s")

    try:
        yield url
    finally:
        server.should_exit = True
        thread.join(timeout=5)


def test_live_root_and_health(live_base_url: str) -> None:
    with httpx.Client(base_url=live_base_url, timeout=10.0) as http:
        r_health = http.get("/api/health")
        assert r_health.status_code == 200
        health = r_health.json()
        assert health["status"] == "ok"
        assert health["service"] == "judge-kaya"

        r_root = http.get("/")
        assert r_root.status_code == 200
        html = r_root.text
        assert "Judge Kaya" in html
        assert "escapeHtml" in html
        assert "Save Verdict Card" in html
        assert "AudioContext" in html
        assert "Offline Showcase Mode" in html
        assert "Copy Summary" in html
        assert "3/3 Exhibits Added" in html


def test_live_demo_cases_and_png_exhibit(live_base_url: str) -> None:
    with httpx.Client(base_url=live_base_url, timeout=10.0) as http:
        resp = http.get("/api/demo-cases")
        assert resp.status_code == 200
        cases = resp.json()["cases"]
        assert len(cases) == 3
        by_id = {c["id"]: c for c in cases}
        assert set(by_id.keys()) == {"aircon-war", "dinner-booking", "singlish-chores"}

        dinner_ev = by_id["dinner-booking"]["evidence"][0]
        assert dinner_ev["owner"] == "party_b"
        assert base64.b64decode(dinner_ev["image_base64"]).startswith(PNG_MAGIC)


def test_live_mock_verdict_get_and_post_e2e(live_base_url: str) -> None:
    with httpx.Client(base_url=live_base_url, timeout=10.0) as http:
        # GET divergence-demo
        r_div = http.get("/api/mock-verdict", params={"case_id": "divergence-demo"})
        assert r_div.status_code == 200
        div = r_div.json()
        assert div["fairness_audit"]["divergence_triggered"] is True
        assert div["fairness_audit"]["order_bias_delta"] > 15
        assert div["fairness_audit"]["tie_breaker"] is not None

        # POST with voice-only + custom screenshot (also verifies [BUG-1] generic routing)
        r_post = http.post(
            "/api/mock-verdict",
            json={
                "turns": [
                    {"speaker": "party_a", "text": None, "audio_base64": FAKE_AUDIO_B64, "duration_seconds": 5.0},
                    {"speaker": "party_b", "text": "You left your notebook on the table!", "duration_seconds": 6.0},
                ],
                "evidence": [
                    {"image_base64": TINY_PNG_B64, "mime_type": "image/png", "owner": "party_b", "caption": "Table photo"}
                ],
            },
        )
        assert r_post.status_code == 200
        body = r_post.json()
        assert body["party_a_pct"] + body["party_b_pct"] == 100
        assert body["dispute_type"] == "mixed"
        assert len(body["evidence_findings"]) >= 1
        assert body["fairness_audit"]["weights_used"]
        assert body["fairness_audit"]["pass_1"]["party_a_scores"] is not None

        # POST rejects whitespace-only turn
        r_bad = http.post(
            "/api/mock-verdict",
            json={
                "turns": [
                    {"speaker": "party_a", "text": "Valid turn"},
                    {"speaker": "party_b", "text": "   "},
                ],
                "evidence": [],
            },
        )
        assert r_bad.status_code == 400
