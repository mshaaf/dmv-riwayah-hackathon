import pytest
from fastapi.testclient import TestClient
from app.main import app, repo_dep
from app.repository import FakeRepository


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()

def _client():
    repo = FakeRepository()
    app.dependency_overrides[repo_dep] = lambda: repo
    return TestClient(app), repo

_PROFILE = {"handle": "sam", "display_name": "Sam", "position": "forward",
            "level": "intermediate", "main_goal": "finishing"}


def test_put_then_get_roundtrips():
    client, _ = _client()
    assert client.put("/profile", json=_PROFILE).status_code == 200
    assert client.get("/profile", params={"handle": "sam"}).json() == _PROFILE

def test_get_unknown_handle_is_null():
    client, _ = _client()
    assert client.get("/profile", params={"handle": "ghost"}).json() is None

def test_upsert_overwrites():
    client, _ = _client()
    client.put("/profile", json=_PROFILE)
    client.put("/profile", json={**_PROFILE, "level": "advanced"})
    assert client.get("/profile", params={"handle": "sam"}).json()["level"] == "advanced"

def test_upsert_creates_user_row():
    client, repo = _client()
    client.put("/profile", json=_PROFILE)
    assert repo._user_id("sam") is not None   # session/plan writes can now key off it

def test_bad_enum_rejected():
    client, _ = _client()
    assert client.put("/profile", json={**_PROFILE, "position": "sweeper"}).status_code == 422
