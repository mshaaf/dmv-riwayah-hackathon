from app.contracts import DescriptorPayload, Metric, PlanRequest, RecoverySummary
from app.coach import (generate_feedback, CONFIDENCE_THRESHOLD, generate_plan,
                       answer_question, recovery_line)

def _descriptor(confidence):
    return DescriptorPayload(drill="shooting_form", contact_frame=10, confidence=confidence,
                             metrics={"knee_flexion_at_contact": Metric(value=18, ideal="25-35", status="low")})

def test_high_confidence_calls_provider(make_provider):
    provider = make_provider()
    fb = generate_feedback(_descriptor(0.86), provider)
    assert provider.feedback_called is True
    assert fb.overall_score == 72

def test_low_confidence_gates_and_skips_provider(make_provider):
    provider = make_provider()
    fb = generate_feedback(_descriptor(0.2), provider)
    assert provider.feedback_called is False
    assert fb.confidence_note is not None
    assert "re-record" in fb.confidence_note.lower()
    assert fb.cues == []

def test_threshold_is_inclusive_lower_bound(make_provider):
    provider = make_provider()
    generate_feedback(_descriptor(CONFIDENCE_THRESHOLD), provider)
    assert provider.feedback_called is True   # exactly 0.5 is allowed

def test_generate_plan_uses_plan_system_and_request(make_provider):
    provider = make_provider(reply="Mon: 20 shots")
    out = generate_plan(provider, PlanRequest(level="beginner", focus="shooting", days_per_week=4))
    assert out == "Mon: 20 shots"
    system, messages = provider.last_chat
    assert "practice plan" in system.lower()
    assert "shooting" in messages[0]["content"]
    assert "4" in messages[0]["content"]

def test_answer_question_threads_history(make_provider):
    provider = make_provider(reply="bend your knee")
    history = [{"role": "user", "content": "earlier"}, {"role": "assistant", "content": "ok"}]
    out = answer_question(provider, "how do I shoot harder?", history)
    assert out == "bend your knee"
    _, messages = provider.last_chat
    assert messages[-1]["content"] == "how do I shoot harder?"   # no recovery -> question untouched
    assert len(messages) == 3

def test_recovery_line_none_is_empty():
    assert recovery_line(None) == ""

def test_recovery_line_bands_and_facts():
    line = recovery_line(RecoverySummary(band="red", score=38, sleep_hours=5.2, resting_hr=61))
    assert line.startswith("Athlete recovery today: RED")
    assert "sleep 5.2h" in line and "resting HR 61" in line
    assert "technique" in line and "avoid maximal effort" in line

def test_recovery_injected_into_plan(make_provider):
    provider = make_provider()
    generate_plan(provider, PlanRequest(level="beginner", focus="shooting",
                  recovery=RecoverySummary(band="green", score=88)))
    _, messages = provider.last_chat
    assert "GREEN" in messages[0]["content"] and "match-tempo" in messages[0]["content"]

def test_recovery_injected_into_chat(make_provider):
    provider = make_provider()
    answer_question(provider, "what should I do today?",
                    recovery=RecoverySummary(band="amber", score=60, hrv_ms=42))
    _, messages = provider.last_chat
    assert "AMBER" in messages[-1]["content"] and "what should I do today?" in messages[-1]["content"]
