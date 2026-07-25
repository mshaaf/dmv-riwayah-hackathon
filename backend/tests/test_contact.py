import pathlib
import pytest
from app.contracts import LandmarkPayload
from app.contact import detect_contact_frame

FIXTURES = pathlib.Path(__file__).parent / "fixtures"

def _payload(ys, vis=1.0, fps=10):
    if isinstance(vis, (int, float)):
        vis = [vis] * len(ys)
    frames = [{"t": i / fps, "landmarks": [
        {"name": "right_foot_index", "x": 0.0, "y": y, "z": 0.0, "visibility": v}]}
        for i, (y, v) in enumerate(zip(ys, vis))]
    return LandmarkPayload(drill="shooting_form", fps=fps, contact_frame=None, frames=frames)

def test_detects_peak_frame_and_confidence():
    # speeds between frames = [1.0, 4.0, 1.0]; peak interval index 1 -> contact frame 2
    cf, conf = detect_contact_frame(_payload([0.0, 0.1, 0.5, 0.6]))
    assert cf == 2
    assert conf == pytest.approx(0.5)   # prominence (4-2)/4=0.5 * vis 1.0

def test_flat_motion_low_confidence():
    cf, conf = detect_contact_frame(_payload([0.0, 1.0, 2.0, 3.0]))
    assert conf == pytest.approx(0.0)

def test_low_visibility_lowers_confidence():
    _, conf = detect_contact_frame(_payload([0.0, 0.1, 0.5, 0.6], vis=0.5))
    assert conf == pytest.approx(0.25)  # 0.5 prominence * 0.5 visibility

def test_missing_foot_landmark_zero_confidence():
    frames = [{"t": 0.0, "landmarks": [
        {"name": "left_hip", "x": 0.4, "y": 0.5, "z": 0.0, "visibility": 1.0}]}]
    payload = LandmarkPayload(drill="shooting_form", fps=30, contact_frame=None, frames=frames)
    assert detect_contact_frame(payload) == (0, 0.0)

def test_single_visible_point_zero_confidence():
    assert detect_contact_frame(_payload([0.5])) == (0, 0.0)

def test_ignores_low_visibility_garbage_points():
    # jumpy occluded points at the ends would otherwise fake the speed peak
    cf, conf = detect_contact_frame(_payload([9.0, 0.0, 0.1, 0.5, 0.6, 9.0],
                                             vis=[0.1, 1.0, 1.0, 1.0, 1.0, 0.1]))
    assert cf == 3
    assert conf == pytest.approx(0.5)

def test_long_clip_fixture_detects_midclip_contact():
    payload = LandmarkPayload.model_validate_json((FIXTURES / "shot_long.json").read_text())
    cf, conf = detect_contact_frame(payload)
    assert cf == 45
    assert conf >= 0.5
