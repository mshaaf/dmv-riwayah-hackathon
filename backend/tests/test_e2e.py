import json, pathlib
from app.contracts import LandmarkPayload
from app.descriptors import load_config, compute_descriptors

FIX = pathlib.Path(__file__).parent / "fixtures" / "shot_clean.json"

def test_fixture_produces_valid_descriptor():
    payload = LandmarkPayload.model_validate_json(FIX.read_text())
    d = compute_descriptors(payload, load_config("shooting_form"))
    assert d.drill == "shooting_form"
    assert d.sport == "soccer"
    assert set(d.metrics) == {
        "plant_foot_angle_deg", "knee_flexion_at_contact", "hip_rotation_deg", "follow_through"}
    # foot rose above hip in the post frame -> full follow-through
    assert d.metrics["follow_through"].value == "full"
    assert all(m.status in ("low", "ok", "high") for m in d.metrics.values())
