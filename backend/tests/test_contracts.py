import pytest
from pydantic import ValidationError
from app.contracts import LandmarkPayload, FeedbackPayload, DescriptorPayload, Metric, Cue

def test_landmark_payload_parses_minimal():
    p = LandmarkPayload.model_validate({
        "drill": "shooting_form", "fps": 30, "contact_frame": None,
        "frames": [{"t": 0.0, "landmarks": [
            {"name": "left_ankle", "x": 0.42, "y": 0.81, "z": -0.1, "visibility": 0.97}]}],
    })
    assert p.sport == "soccer"          # default applied
    assert p.frames[0].landmarks[0].name == "left_ankle"

def test_metric_rejects_bad_status():
    with pytest.raises(ValidationError):
        Metric(value=18, ideal="25-35", status="bananas")

def test_feedback_roundtrips_json():
    fb = FeedbackPayload(overall_score=72, headline="Solid base",
                         cues=[Cue(issue="i", fix="f", drill="d")], confidence_note=None)
    assert FeedbackPayload.model_validate_json(fb.model_dump_json()) == fb

def test_descriptor_holds_metrics():
    d = DescriptorPayload(drill="shooting_form", contact_frame=47, confidence=0.86,
                          metrics={"knee_flexion_at_contact": Metric(value=18, ideal="25-35", status="low")})
    assert d.metrics["knee_flexion_at_contact"].status == "low"
