import pytest
from fastapi.testclient import TestClient
from app.main import app, provider_dep, repo_dep
from app.repository import FakeRepository
from tests.test_api import _good_payload


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()

def _client(provider, repo=None):
    repo = repo or FakeRepository()
    app.dependency_overrides[provider_dep] = lambda: provider
    app.dependency_overrides[repo_dep] = lambda: repo
    return TestClient(app), repo

def _session_body(**over):
    return {"handle": "sam", "payload": _good_payload(), **over}


def test_post_session_persists_and_returns_feedback(make_provider):   # AC-1
    client, repo = _client(make_provider())
    resp = client.post("/sessions", json=_session_body())
    assert resp.status_code == 200
    body = resp.json()
    assert body["feedback"]["overall_score"] == 72
    (row,) = repo.list_sessions("sam")
    assert row["id"] == body["session_id"]
    assert row["overall_score"] == 72
    assert "landmark_json" not in row   # session rows stay slim for the UI
    assert repo.get_progress("sam", "shooting_form")[0].overall_score == 72

def test_low_confidence_persists_gated_feedback(make_provider):   # AC-2
    provider = make_provider()
    payload = _good_payload()
    payload["contact_frame"] = None   # auto-detect: 1 visible foot point -> confidence 0.0
    client, repo = _client(provider)
    resp = client.post("/sessions", json=_session_body(payload=payload))
    assert resp.status_code == 200
    assert resp.json()["feedback"]["overall_score"] == 0
    assert not provider.feedback_called   # LLM never called below the gate
    assert repo.get_progress("sam", "shooting_form")[0].overall_score == 0

def test_invalid_payload_persists_nothing(make_provider):
    client, repo = _client(make_provider())
    body = _session_body()
    body["payload"]["frames"] = []
    assert client.post("/sessions", json=body).status_code == 422
    assert repo.list_sessions("sam") == []

def test_get_sessions_newest_first(make_provider):   # AC-3
    client, _ = _client(make_provider())
    ids = [client.post("/sessions", json=_session_body()).json()["session_id"]
           for _ in range(2)]
    got = [s["id"] for s in client.get("/sessions", params={"handle": "sam"}).json()]
    assert got == ids[::-1]

def test_progress_trend_across_sessions(make_provider):   # AC-4
    client, _ = _client(make_provider())
    for _ in range(3):
        client.post("/sessions", json=_session_body())
    trend = client.get("/progress", params={"handle": "sam"}).json()
    assert [p["overall_score"] for p in trend] == [72, 72, 72]
    assert trend == sorted(trend, key=lambda p: p["created_at"])

def test_unknown_handle_empty(make_provider):   # AC-5
    client, _ = _client(make_provider())
    assert client.get("/sessions", params={"handle": "ghost"}).json() == []
    assert client.get("/progress", params={"handle": "ghost"}).json() == []
