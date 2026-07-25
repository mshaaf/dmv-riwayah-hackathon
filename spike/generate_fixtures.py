#!/usr/bin/env python3
"""Generate SYNTHETIC shooting-form Landmark-JSON fixtures.

These are *not* from real video — they are deterministic, biomechanically-plausible
stand-ins so the backend has 33-landmark contract-A inputs to exercise the full
/analyze pipeline before the real browser spike (spike/pose-spike.html) exports
fixtures from actual clips.

Conforms to contract A:
  { drill, sport, fps, contact_frame, frames:[{t, landmarks:[{name,x,y,z,visibility}]}] }

The kicking foot (right) gets a clean single speed peak at the contact frame, so
the backend's auto-detector lands on it. Body + plant leg are static across frames
so contact-frame geometry is stable. Run with no deps:  python3 generate_fixtures.py
"""
import json
import math
import pathlib

FPS = 30
N = 24
CONTACT = 12  # intended contact frame (largest foot displacement at interval 11->12)

# 33 MediaPipe pose landmark names, index-ordered.
NAMES = [
    "nose", "left_eye_inner", "left_eye", "left_eye_outer", "right_eye_inner",
    "right_eye", "right_eye_outer", "left_ear", "right_ear", "mouth_left",
    "mouth_right", "left_shoulder", "right_shoulder", "left_elbow", "right_elbow",
    "left_wrist", "right_wrist", "left_pinky", "right_pinky", "left_index",
    "right_index", "left_thumb", "right_thumb", "left_hip", "right_hip",
    "left_knee", "right_knee", "left_ankle", "right_ankle", "left_heel",
    "right_heel", "left_foot_index", "right_foot_index",
]

# Static body pose (side-on, kicking=right => plant=left). Tuned so contact-frame
# metrics land in plausible ranges: plant-foot angle ~24 (ok), knee flexion ~32 (ok),
# hip rotation ~36 (ok).
STATIC = {
    "nose": (0.50, 0.18), "left_eye": (0.49, 0.16), "right_eye": (0.51, 0.16),
    "left_ear": (0.47, 0.17), "right_ear": (0.53, 0.17),
    "left_shoulder": (0.40, 0.30), "right_shoulder": (0.60, 0.30),
    "left_elbow": (0.36, 0.45), "right_elbow": (0.64, 0.45),
    "left_wrist": (0.34, 0.58), "right_wrist": (0.66, 0.58),
    "left_hip": (0.43, 0.55), "right_hip": (0.57, 0.65),
    "left_knee": (0.50, 0.74), "left_ankle": (0.46, 0.93),
    "left_heel": (0.44, 0.95), "left_foot_index": (0.52, 0.915),
}
# Fill the remaining named landmarks with neutral placeholders near the torso so
# every frame carries all 33 names (the contract is name-keyed, not index-keyed).
for _n in NAMES:
    STATIC.setdefault(_n, (0.50, 0.40))


def kicking_foot_xy(i):
    """Right-foot-index path in three explicit segments, sized so the single
    largest inter-frame displacement is the strike at the 11->12 interval (giving
    a clean, dominant speed peak at CONTACT=12):

      - backswing/approach (0..11): gentle near-linear glide to the ball, low & forward
      - strike (11->12):            one big jump as the foot whips up through the ball
      - follow-through (12..23):    linear rise up & forward, every step < the strike
    """
    if i <= 11:
        t = i / 11
        return (round(0.40 + 0.20 * t, 5), round(0.82 + 0.085 * t, 5))   # -> (0.60, 0.905)
    t = (i - 12) / (N - 1 - 12)                                          # frames 12..23 -> 0..1
    return (round(0.67 + 0.07 * t, 5), round(0.80 - 0.38 * t, 5))        # strike lands at (0.67, 0.80)


def build_frames(foot_visibility):
    frames = []
    for i in range(N):
        rfx, rfy = kicking_foot_xy(i)
        # right (kicking) leg loosely tracks the foot so the skeleton is coherent
        pose = dict(STATIC)
        pose["right_foot_index"] = (rfx, rfy)
        pose["right_heel"] = (round(rfx - 0.03, 5), round(min(rfy + 0.02, 0.97), 5))
        pose["right_ankle"] = (round(rfx - 0.02, 5), round(min(rfy + 0.01, 0.97), 5))
        pose["right_knee"] = (round(0.58 + (rfx - 0.55) * 0.4, 5), round(0.74 - (0.905 - rfy) * 0.3, 5))
        landmarks = []
        for name in NAMES:
            x, y = pose[name]
            vis = foot_visibility if name == "right_foot_index" else max(foot_visibility, 0.9)
            landmarks.append({"name": name, "x": x, "y": y, "z": 0.0, "visibility": round(vis, 3)})
        frames.append({"t": round(i / FPS, 4), "landmarks": landmarks})
    return frames


def speed_peak(frames):
    """Mirror of backend contact detection, to self-verify the peak frame + confidence."""
    pts, vis = [], []
    for fr in frames:
        for lm in fr["landmarks"]:
            if lm["name"] == "right_foot_index":
                pts.append((lm["x"], lm["y"]))
                vis.append(lm["visibility"])
                break
    speeds = [math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * FPS
              for i in range(1, len(pts))]
    peak = max(speeds)
    cf = speeds.index(peak) + 1
    mean = sum(speeds) / len(speeds)
    prominence = (peak - mean) / peak if peak > 0 else 0.0
    mean_vis = sum(vis) / len(vis)
    return cf, round(prominence * mean_vis, 2)


def write(name, foot_visibility, contact_frame):
    frames = build_frames(foot_visibility)
    cf, conf = speed_peak(frames)
    payload = {
        "drill": "shooting_form", "sport": "soccer", "fps": FPS,
        "contact_frame": contact_frame, "frames": frames,
    }
    out = pathlib.Path(__file__).parent / "fixtures" / name
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2))
    gate = "PASS (>=0.5)" if conf >= 0.5 else "GATED (<0.5)"
    print(f"{name}: {len(frames)} frames, auto-detected contact frame {cf}, "
          f"confidence {conf} -> {gate}")
    return cf


def main():
    # Clean, high-visibility shot -> auto-detect viable, passes confidence gate.
    cf = write("synthetic_shot_clean.json", foot_visibility=0.97, contact_frame=None)
    assert cf == CONTACT, f"expected contact frame {CONTACT}, got {cf}"
    # Low foot visibility -> confidence below 0.5, exercises the re-record gate.
    write("synthetic_shot_lowvis.json", foot_visibility=0.35, contact_frame=None)
    print("Done. Drop REAL exports from spike/pose-spike.html into backend/tests/fixtures/.")


if __name__ == "__main__":
    main()
