import math
from .contracts import LandmarkPayload

VIS_MIN = 0.5   # occluded foot points give garbage positions -> fake speed peaks

def detect_contact_frame(payload: LandmarkPayload, kicking_side: str = "right") -> tuple[int, float]:
    """Find the contact frame via the kicking-foot speed peak; return (frame, confidence)."""
    foot = f"{kicking_side}_foot_index"
    idxs, pts, vis = [], [], []
    for i, frame in enumerate(payload.frames):
        for lm in frame.landmarks:
            if lm.name == foot and lm.visibility >= VIS_MIN:
                idxs.append(i)
                pts.append((lm.x, lm.y))
                vis.append(lm.visibility)
                break
    if len(pts) < 2:
        return 0, 0.0
    speeds = []
    for i in range(1, len(pts)):
        dt = (idxs[i] - idxs[i - 1]) / payload.fps   # real gap, so skipped frames don't fake spikes
        speeds.append(math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / dt)
    peak = max(speeds)
    contact_frame = idxs[speeds.index(peak) + 1]   # frame at end of fastest interval
    mean_speed = sum(speeds) / len(speeds)
    prominence = (peak - mean_speed) / peak if peak > 0 else 0.0
    mean_vis = sum(vis) / len(vis)
    return contact_frame, round(prominence * mean_vis, 2)
