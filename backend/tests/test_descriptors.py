import math
import pytest
from app.contracts import Frame, LandmarkPayload
from app.descriptors import status_for, load_config, compute_descriptors, _hip_rotation_deg

def test_status_for():
    assert status_for(10, 20, 28) == "low"
    assert status_for(24, 20, 28) == "ok"
    assert status_for(40, 20, 28) == "high"

def test_load_config_shooting_form():
    cfg = load_config("shooting_form")
    assert cfg["kicking_side"] == "right"
    assert cfg["metrics"]["knee_flexion_at_contact"]["ideal_min"] == 25

def _contact_frame_landmarks():
    return [
        {"name": "left_shoulder",  "x": 0.40, "y": 0.30, "z": 0, "visibility": 1.0},
        {"name": "right_shoulder", "x": 0.60, "y": 0.30, "z": 0, "visibility": 1.0},
        {"name": "left_hip",       "x": 0.42, "y": 0.55, "z": 0, "visibility": 1.0},
        {"name": "right_hip",      "x": 0.58, "y": 0.71, "z": 0, "visibility": 1.0},
        {"name": "left_knee",      "x": 0.42, "y": 0.75, "z": 0, "visibility": 1.0},
        {"name": "left_ankle",     "x": 0.62, "y": 0.75, "z": 0, "visibility": 1.0},
        {"name": "left_heel",      "x": 0.40, "y": 0.95, "z": 0, "visibility": 1.0},
        {"name": "left_foot_index","x": 0.50, "y": 0.95, "z": 0, "visibility": 1.0},
    ]

def test_compute_descriptors_manual_contact_frame():
    payload = LandmarkPayload(drill="shooting_form", fps=30, contact_frame=0, frames=[
        {"t": 0.0, "landmarks": _contact_frame_landmarks()},
        {"t": 0.03, "landmarks": [
            {"name": "right_foot_index", "x": 0.6, "y": 0.90, "z": 0, "visibility": 1.0}]},
    ])
    d = compute_descriptors(payload, load_config("shooting_form"))

    assert d.contact_frame == 0
    assert d.confidence == 1.0                       # manual override
    m = d.metrics
    assert m["knee_flexion_at_contact"].value == pytest.approx(90.0)  # 180 - 90
    assert m["knee_flexion_at_contact"].status == "high"
    assert m["knee_flexion_at_contact"].ideal == "25-35"
    assert m["plant_foot_angle_deg"].value == pytest.approx(0.0)
    assert m["plant_foot_angle_deg"].status == "low"
    assert m["hip_rotation_deg"].value == pytest.approx(45.0)
    assert m["hip_rotation_deg"].status == "ok"
    assert m["follow_through"].value == "truncated"   # foot stayed below hip
    assert m["follow_through"].status == "low"

def _torso_frame(shoulder_tilt_deg, hip_tilt_deg):
    """Frame whose shoulder/hip lines sit at known signed tilts (y-down image coords)."""
    sy = 0.20 * math.tan(math.radians(shoulder_tilt_deg))
    hy = 0.16 * math.tan(math.radians(hip_tilt_deg))
    return Frame(t=0.0, landmarks=[
        {"name": "left_shoulder",  "x": 0.40, "y": 0.30,      "z": 0, "visibility": 1.0},
        {"name": "right_shoulder", "x": 0.60, "y": 0.30 + sy, "z": 0, "visibility": 1.0},
        {"name": "left_hip",       "x": 0.42, "y": 0.55,      "z": 0, "visibility": 1.0},
        {"name": "right_hip",      "x": 0.58, "y": 0.55 + hy, "z": 0, "visibility": 1.0},
    ])

def test_hip_rotation_square_hips_is_zero():
    assert _hip_rotation_deg(_torso_frame(0, 0)) == pytest.approx(0.0)

def test_hip_rotation_opposite_tilts_add():
    # review failure case: shoulders -11deg, hips +14deg -> true relative rotation 25deg
    # (old unsigned abs-diff reported ~3deg)
    assert _hip_rotation_deg(_torso_frame(-11, 14)) == pytest.approx(25.0)

def test_hip_rotation_is_direction_agnostic():
    # convention: magnitude only, 0..180 -- rotating the other way reads the same
    assert _hip_rotation_deg(_torso_frame(14, -11)) == pytest.approx(25.0)

def test_hip_rotation_wraps_at_180():
    # shoulder line at +179deg vs hip line at -179deg is a 2deg rotation, not 358
    t = math.tan(math.radians(1))
    frame = Frame(t=0.0, landmarks=[
        {"name": "left_shoulder",  "x": 0.60, "y": 0.30,             "z": 0, "visibility": 1.0},
        {"name": "right_shoulder", "x": 0.40, "y": 0.30 + 0.20 * t,  "z": 0, "visibility": 1.0},
        {"name": "left_hip",       "x": 0.58, "y": 0.55,             "z": 0, "visibility": 1.0},
        {"name": "right_hip",      "x": 0.42, "y": 0.55 - 0.16 * t,  "z": 0, "visibility": 1.0},
    ])
    assert _hip_rotation_deg(frame) == pytest.approx(2.0)

def test_compute_descriptors_missing_foot_in_post_frame():
    """Test that follow_through handles post-contact frames missing the kicking foot."""
    payload = LandmarkPayload(drill="shooting_form", fps=30, contact_frame=0, frames=[
        {"t": 0.0, "landmarks": _contact_frame_landmarks()},
        {"t": 0.03, "landmarks": [
            {"name": "left_shoulder", "x": 0.40, "y": 0.30, "z": 0, "visibility": 1.0}]},
    ])
    d = compute_descriptors(payload, load_config("shooting_form"))

    assert d.contact_frame == 0
    assert d.metrics["follow_through"].value == "truncated"
    assert d.metrics["follow_through"].status == "low"
