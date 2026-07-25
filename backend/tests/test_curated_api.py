import pytest
from fastapi.testclient import TestClient
from app.main import app, repo_dep, _drill_catalog
from app.contracts import PlayerProfile
from app.curation import POSITION_MIX, assemble_sessions


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()

def _client(repo=None):
    from app.repository import FakeRepository
    repo = repo or FakeRepository()
    app.dependency_overrides[repo_dep] = lambda: repo
    return TestClient(app), repo

CATALOG = _drill_catalog()


def test_position_leads_the_mix():
    sessions = assemble_sessions(
        PlayerProfile(handle="a", position="forward", main_goal="finishing"), CATALOG)
    your_game = next(s for s in sessions if s.id == "your_game")
    assert your_game.drills   # non-empty
    assert all(d.category in POSITION_MIX["forward"] for d in your_game.drills)

def test_goal_boosts_its_category():
    # A defender (no shooting in the base mix) whose goal is finishing gets shooting pulled in.
    sessions = assemble_sessions(
        PlayerProfile(handle="a", position="defender", main_goal="finishing"), CATALOG)
    goal = next(s for s in sessions if s.id == "goal_focus")
    assert any(d.category == "shooting" for d in goal.drills)

def test_level_filters_difficulty():
    beginner = assemble_sessions(PlayerProfile(handle="a", position="midfielder"), CATALOG)
    picked = [d.difficulty for s in beginner for d in s.drills]
    assert picked.count("beginner") >= picked.count("advanced")   # best-fit-level leads

def test_quick_hit_is_the_shortest_option():
    sessions = assemble_sessions(PlayerProfile(handle="a"), CATALOG)
    quick = next(s for s in sessions if s.id == "quick_hit")
    assert len(quick.drills) == 2
    assert quick.est_min <= min(s.est_min for s in sessions)   # genuinely the quickest

def test_goalkeeper_falls_back_to_outfield_drills():
    gk = assemble_sessions(PlayerProfile(handle="a", position="goalkeeper"), CATALOG)
    assert all(s.drills for s in gk)   # no GK drills exist, but sessions still fill

def test_deterministic():
    p = PlayerProfile(handle="a", position="forward", main_goal="dribbling", level="advanced")
    assert assemble_sessions(p, CATALOG) == assemble_sessions(p, CATALOG)

def test_endpoint_defaults_when_no_profile():
    client, _ = _client()
    resp = client.get("/sessions/curated", params={"handle": "ghost"})
    assert resp.status_code == 200
    assert len(resp.json()) == 3   # beginner default, never an error

def test_endpoint_uses_stored_profile():
    client, repo = _client()
    client.put("/profile", json={"handle": "sam", "display_name": "Sam",
                                 "position": "forward", "level": "beginner",
                                 "main_goal": "finishing"})
    titles = [s["title"] for s in client.get("/sessions/curated",
                                             params={"handle": "sam"}).json()]
    assert any("Forward" in t for t in titles)
