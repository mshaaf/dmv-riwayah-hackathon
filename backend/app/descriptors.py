import pathlib
import yaml
from .contracts import LandmarkPayload, DescriptorPayload, Metric
from .contact import detect_contact_frame
from .geometry import angle_deg, line_angle_deg, signed_line_angle_deg

CONFIG_DIR = pathlib.Path(__file__).parent / "config"

def status_for(value: float, lo: float, hi: float) -> str:
    if value < lo:
        return "low"
    if value > hi:
        return "high"
    return "ok"

def load_config(drill: str) -> dict:
    with open(CONFIG_DIR / f"metrics_{drill}.yaml") as fh:
        return yaml.safe_load(fh)

def _xy(frame, name):
    for lm in frame.landmarks:
        if lm.name == name:
            return (lm.x, lm.y)
    raise KeyError(name)

def _hip_rotation_deg(frame) -> float:
    """Shoulder-vs-hip line rotation in the image plane, 0..180 degrees.

    Definition: signed angle (atan2) of the left->right shoulder line minus the
    signed angle of the left->right hip line, normalized into (-180, 180], then
    abs()'d -- magnitude only, direction-agnostic. Signed math keeps opposite
    tilts additive (shoulders -11deg / hips +14deg reads 25deg, not 3deg as the
    old unsigned abs-diff did). Uses image x-y only: MediaPipe z is relative
    and too unreliable for a depth-based estimate, so for a side-on camera this
    is a 2D proxy that under-observes pelvis rotation about the vertical axis.
    """
    diff = (signed_line_angle_deg(_xy(frame, "left_shoulder"), _xy(frame, "right_shoulder"))
            - signed_line_angle_deg(_xy(frame, "left_hip"), _xy(frame, "right_hip")))
    return abs((diff + 180.0) % 360.0 - 180.0)

def _follow_through(payload, contact_frame, kicking_side) -> str:
    hip_y = _xy(payload.frames[contact_frame], f"{kicking_side}_hip")[1]
    foot = f"{kicking_side}_foot_index"
    post = payload.frames[contact_frame + 1:]
    if not post:
        return "truncated"
    ys = [_xy(fr, foot)[1] for fr in post if any(lm.name == foot for lm in fr.landmarks)]
    if not ys:
        return "truncated"
    min_y = min(ys)
    return "full" if min_y < hip_y else "truncated"   # smaller y = higher in frame

def compute_descriptors(payload: LandmarkPayload, config: dict) -> DescriptorPayload:
    side = config["kicking_side"]
    plant = "left" if side == "right" else "right"

    if payload.contact_frame is not None:
        cf, confidence = payload.contact_frame, 1.0
    else:
        cf, confidence = detect_contact_frame(payload, side)

    frame = payload.frames[cf]
    raw = {
        "plant_foot_angle_deg": line_angle_deg(_xy(frame, f"{plant}_heel"),
                                               _xy(frame, f"{plant}_foot_index")),
        "knee_flexion_at_contact": 180.0 - angle_deg(_xy(frame, f"{plant}_hip"),
                                                     _xy(frame, f"{plant}_knee"),
                                                     _xy(frame, f"{plant}_ankle")),
        "hip_rotation_deg": _hip_rotation_deg(frame),
        "follow_through": _follow_through(payload, cf, side),
    }

    metrics: dict[str, Metric] = {}
    for name, spec in config["metrics"].items():
        value = raw[name]
        if spec.get("type") == "categorical":
            ideal = spec["ideal"]
            metrics[name] = Metric(value=value, ideal=ideal,
                                   status="ok" if value == ideal else "low")
        else:
            lo, hi = spec["ideal_min"], spec["ideal_max"]
            value = round(value, 1)
            metrics[name] = Metric(value=value, ideal=f"{lo}-{hi}", status=status_for(value, lo, hi))

    return DescriptorPayload(drill=payload.drill, sport=payload.sport,
                             contact_frame=cf, confidence=round(confidence, 2), metrics=metrics)
