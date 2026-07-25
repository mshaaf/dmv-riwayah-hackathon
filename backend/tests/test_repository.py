from app.contracts import (Cue, DescriptorPayload, FeedbackPayload, Frame, Landmark,
                           LandmarkPayload, Metric)
from app.repository import FakeRepository


def _payload(drill="shooting_form"):
    return LandmarkPayload(drill=drill, fps=30, frames=[
        Frame(t=0.0, landmarks=[Landmark(name="left_ankle", x=0.4, y=0.8, z=0.0, visibility=1.0)])])

def _descriptor(score_hint=1):
    return DescriptorPayload(drill="shooting_form", contact_frame=0, confidence=0.9,
                             metrics={"m": Metric(value=score_hint, ideal="1-2", status="ok")})

def _feedback(score=72):
    return FeedbackPayload(overall_score=score, headline="h",
                           cues=[Cue(issue="i", fix="f", drill="d")])

def _save(repo, handle, score):
    uid = repo.get_or_create_user(handle)
    sid = repo.save_session(uid, _payload())
    repo.save_score(sid, _descriptor(), _feedback(score))
    return sid


def test_get_or_create_idempotent():   # AC-6
    repo = FakeRepository()
    assert repo.get_or_create_user("sam") == repo.get_or_create_user("sam")
    assert repo.get_or_create_user("alex") != repo.get_or_create_user("sam")

def test_session_score_round_trip():
    repo = FakeRepository()
    sid = _save(repo, "sam", 60)
    (row,) = repo.list_sessions("sam")
    assert row["id"] == sid
    assert row["drill"] == "shooting_form"
    assert row["overall_score"] == 60
    assert "landmark_json" not in row   # rows stay slim for the UI

def test_list_sessions_newest_first():   # AC-3
    repo = FakeRepository()
    first = _save(repo, "sam", 50)
    second = _save(repo, "sam", 60)
    assert [s["id"] for s in repo.list_sessions("sam")] == [second, first]

def test_progress_ordered_oldest_first():   # AC-4
    repo = FakeRepository()
    for score in (50, 60, 70):
        _save(repo, "sam", score)
    assert [p.overall_score for p in repo.get_progress("sam", "shooting_form")] == [50, 60, 70]

def test_progress_filters_by_drill():
    repo = FakeRepository()
    _save(repo, "sam", 50)
    assert repo.get_progress("sam", "juggling") == []

def test_unknown_handle_empty_lists():   # AC-5
    repo = FakeRepository()
    assert repo.list_sessions("nobody") == []
    assert repo.get_progress("nobody", "shooting_form") == []
    assert repo.list_plans("nobody") == []

def test_plans_round_trip():
    repo = FakeRepository()
    uid = repo.get_or_create_user("sam")
    repo.save_plan(uid, "shooting", "Mon: shots")
    (plan,) = repo.list_plans("sam")
    assert plan["plan_text"] == "Mon: shots"
    assert plan["drill_focus"] == "shooting"
