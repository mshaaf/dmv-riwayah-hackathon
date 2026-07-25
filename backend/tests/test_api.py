import json
import pathlib
import pytest
from fastapi.testclient import TestClient
from app.main import app, provider_dep

FIXTURES = pathlib.Path(__file__).parent / "fixtures"

@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()

def _client(fake):
    app.dependency_overrides[provider_dep] = lambda: fake
    return TestClient(app)

def _good_payload():
    return {"drill": "shooting_form", "fps": 30, "contact_frame": 0, "frames": [
        {"t": 0.0, "landmarks": [
            {"name": "left_shoulder",  "x": 0.40, "y": 0.30, "z": 0, "visibility": 1.0},
            {"name": "right_shoulder", "x": 0.60, "y": 0.30, "z": 0, "visibility": 1.0},
            {"name": "left_hip",       "x": 0.42, "y": 0.55, "z": 0, "visibility": 1.0},
            {"name": "right_hip",      "x": 0.58, "y": 0.71, "z": 0, "visibility": 1.0},
            {"name": "left_knee",      "x": 0.42, "y": 0.75, "z": 0, "visibility": 1.0},
            {"name": "left_ankle",     "x": 0.62, "y": 0.75, "z": 0, "visibility": 1.0},
            {"name": "left_heel",      "x": 0.40, "y": 0.95, "z": 0, "visibility": 1.0},
            {"name": "left_foot_index","x": 0.50, "y": 0.95, "z": 0, "visibility": 1.0}]},
        {"t": 0.03, "landmarks": [
            {"name": "right_foot_index", "x": 0.6, "y": 0.90, "z": 0, "visibility": 1.0}]}]}

def test_analyze_returns_feedback(make_provider):
    client = _client(make_provider())
    resp = client.post("/analyze", json=_good_payload())
    assert resp.status_code == 200
    body = resp.json()
    assert body["overall_score"] == 72
    # response carries the descriptor metrics for the UI tiles
    assert body["metrics"], "metrics missing from /analyze response"
    for m in body["metrics"].values():
        assert m["status"] in ("low", "ok", "high") and "ideal" in m

def test_coach_plan(make_provider):
    client = _client(make_provider(reply="Mon: shots"))
    resp = client.post("/coach/plan", json={"level": "beginner", "focus": "shooting", "days_per_week": 3})
    assert resp.status_code == 200
    assert resp.json() == {"plan": "Mon: shots"}

def test_cors_preflight_allows_localhost_origin(make_provider):
    client = _client(make_provider())
    resp = client.options("/analyze", headers={
        "Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"})
    assert resp.status_code == 200
    assert resp.headers["access-control-allow-origin"] == "http://localhost:5173"

def test_analyze_empty_frames_422(make_provider):
    client = _client(make_provider())
    payload = _good_payload()
    payload["frames"] = []
    resp = client.post("/analyze", json=payload)
    assert resp.status_code == 422
    assert "re-record" in resp.json()["detail"]

def test_analyze_contact_frame_out_of_range_422(make_provider):
    client = _client(make_provider())
    for cf in (99, -1):
        payload = _good_payload()
        payload["contact_frame"] = cf
        resp = client.post("/analyze", json=payload)
        assert resp.status_code == 422

def test_analyze_unknown_drill_422(make_provider):
    client = _client(make_provider())
    payload = _good_payload()
    payload["drill"] = "juggling"
    resp = client.post("/analyze", json=payload)
    assert resp.status_code == 422

def test_analyze_occluded_landmarks_422(make_provider):
    client = _client(make_provider())
    payload = json.loads((FIXTURES / "shot_occluded.json").read_text())
    resp = client.post("/analyze", json=payload)
    assert resp.status_code == 422
    assert "re-record" in resp.json()["detail"]

def test_manual_contact_frame_bypasses_autodetect(make_provider):
    fake = make_provider()
    seen = []
    orig = fake.feedback
    fake.feedback = lambda d: (seen.append(d), orig(d))[1]
    client = _client(fake)
    resp = client.post("/analyze", json=_good_payload())   # contact_frame: 0
    assert resp.status_code == 200
    # manual frame used verbatim, confidence pinned to 1.0 (auto-detect would give < 1)
    assert seen[0].contact_frame == 0
    assert seen[0].confidence == 1.0

def test_coach_chat(make_provider):
    client = _client(make_provider(reply="bend your knee"))
    resp = client.post("/coach/chat", json={"question": "how to shoot harder?"})
    assert resp.status_code == 200
    assert resp.json() == {"reply": "bend your knee"}
