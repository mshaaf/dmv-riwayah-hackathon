import pytest
from fastapi.testclient import TestClient
from app.main import app, provider_dep, repo_dep
from app.repository import FakeRepository


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()

def _client(provider):
    repo = FakeRepository()
    app.dependency_overrides[provider_dep] = lambda: provider
    app.dependency_overrides[repo_dep] = lambda: repo
    return TestClient(app), repo

def _plan_body(**over):
    return {"level": "beginner", "focus": "shooting", "days_per_week": 3, **over}


def test_plan_persisted_and_listed(make_provider):   # AC-7
    client, _ = _client(make_provider(reply="Mon: shots"))
    resp = client.post("/coach/plan", json=_plan_body(handle="sam"))
    assert resp.json() == {"plan": "Mon: shots"}
    (plan,) = client.get("/plans", params={"handle": "sam"}).json()
    assert plan["plan_text"] == "Mon: shots"
    assert plan["drill_focus"] == "shooting"

def test_plan_without_handle_stays_stateless(make_provider):
    client, repo = _client(make_provider(reply="Mon: shots"))
    assert client.post("/coach/plan", json=_plan_body()).status_code == 200
    assert repo._plans == []
