"""POST /analyze/video — the mobile upload flow. Pose extraction itself is stubbed:
mediapipe is an optional extra and the suite stays hermetic.
"""
import json
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from app import video
from app.main import app, provider_dep

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "shot_clean.json").read_text())


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()

def _post(client, name="shot.mp4"):
    return client.post("/analyze/video", files={"file": (name, b"fake-bytes", "video/mp4")})


def test_upload_returns_payload_and_feedback(monkeypatch, make_provider):
    provider = make_provider()
    app.dependency_overrides[provider_dep] = lambda: provider
    seen = {}

    def fake_extract(path, drill="shooting_form", sport="soccer"):
        seen["bytes"] = Path(path).read_bytes()          # the upload really reached disk
        return video.LandmarkPayload(**FIXTURE)

    monkeypatch.setattr(video, "extract_landmarks", fake_extract)
    r = TestClient(app).post("/analyze/video",
                             files={"file": ("shot.mp4", b"fake-bytes", "video/mp4")})
    assert r.status_code == 200, r.text
    assert seen["bytes"] == b"fake-bytes"
    body = r.json()
    assert body["feedback"]["overall_score"] == 72          # from the fake provider
    assert body["payload"]["frames"]                        # Contract A returned for save + overlay

def test_undecodable_clip_is_422_not_500(monkeypatch, make_provider):
    app.dependency_overrides[provider_dep] = lambda: make_provider()

    def boom(path, drill="shooting_form", sport="soccer"):
        raise video.VideoUnreadable("cannot decode shot.mp4")

    monkeypatch.setattr(video, "extract_landmarks", boom)
    r = _post(TestClient(app))
    assert r.status_code == 422
    assert "re-record" in r.json()["detail"].lower()

def test_missing_mediapipe_is_503(monkeypatch, make_provider):
    app.dependency_overrides[provider_dep] = lambda: make_provider()

    def boom(path, drill="shooting_form", sport="soccer"):
        raise RuntimeError(video.MISSING_DEPS)

    monkeypatch.setattr(video, "extract_landmarks", boom)
    r = _post(TestClient(app))
    assert r.status_code == 503
    assert "video" in r.json()["detail"]
