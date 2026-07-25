"""Video file -> Contract A landmark JSON, server-side.

The web app extracts pose in the browser (no video ever uploaded). Expo Go can't:
MediaPipe on-device needs native modules and a dev-client build. So the mobile
Record flow uploads the clip and pose runs here instead — same 33 BlazePose
landmarks, same Contract A, so nothing downstream changes.

MediaPipe is an optional extra (`pip install -e ".[video]"`) — it's ~100MB and the
hermetic test suite never needs it.
"""
from pathlib import Path
from .contracts import Frame, Landmark, LandmarkPayload

# Index -> name, verbatim from frontend/src/cv/PoseExtractor.tsx (BlazePose order).
NAMES = [
    "nose", "left_eye_inner", "left_eye", "left_eye_outer", "right_eye_inner", "right_eye",
    "right_eye_outer", "left_ear", "right_ear", "mouth_left", "mouth_right",
    "left_shoulder", "right_shoulder", "left_elbow", "right_elbow", "left_wrist", "right_wrist",
    "left_pinky", "right_pinky", "left_index", "right_index", "left_thumb", "right_thumb",
    "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle",
    "left_heel", "right_heel", "left_foot_index", "right_foot_index",
]

MISSING_DEPS = ("Server-side pose needs the video extra: "
                'pip install -e ".[video]" in backend/ (mediapipe + opencv).')

MAX_FRAMES = 600        # ~20s at 30fps; longer clips are truncated, not rejected
WORK_WIDTH = 640        # downscale before pose — 4K phone clips are otherwise painfully slow

# Same lite model the web app pulls from the CDN, cached next to the code on first use.
MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
             "pose_landmarker_lite/float16/1/pose_landmarker_lite.task")
MODEL_PATH = Path(__file__).parent / "models" / "pose_landmarker_lite.task"


class VideoUnreadable(Exception):
    """The uploaded file isn't a video we can decode."""


def _model_path() -> Path:
    """Download the pose model once (~5MB); needs network on the very first call."""
    if not MODEL_PATH.exists():
        import ssl
        import certifi                      # python.org builds have no system CA store
        from urllib.request import urlopen
        MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(MODEL_URL, context=ssl.create_default_context(cafile=certifi.where())) as r:
            tmp = MODEL_PATH.with_suffix(".part")
            tmp.write_bytes(r.read())       # via .part so an interrupted download can't be cached
            tmp.replace(MODEL_PATH)
    return MODEL_PATH


def extract_landmarks(path: str | Path, drill: str = "shooting_form",
                      sport: str = "soccer") -> LandmarkPayload:
    """Run MediaPipe Pose over every frame; frames with no person are skipped."""
    try:
        import cv2
        import mediapipe as mp
        from mediapipe.tasks.python import BaseOptions
        from mediapipe.tasks.python.vision import (PoseLandmarker, PoseLandmarkerOptions,
                                                   RunningMode)
    except ImportError as e:                                  # pragma: no cover - env-dependent
        raise RuntimeError(MISSING_DEPS) from e

    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        raise VideoUnreadable(f"cannot decode {Path(path).name}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    options = PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(_model_path())),
        running_mode=RunningMode.VIDEO, num_poses=1)
    frames: list[Frame] = []
    try:
        with PoseLandmarker.create_from_options(options) as landmarker:
            i = 0
            while i < MAX_FRAMES:
                ok, img = cap.read()
                if not ok:
                    break
                h, w = img.shape[:2]
                if w > WORK_WIDTH:
                    img = cv2.resize(img, (WORK_WIDTH, int(h * WORK_WIDTH / w)))
                rgb = mp.Image(image_format=mp.ImageFormat.SRGB,
                               data=cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
                res = landmarker.detect_for_video(rgb, int(i / fps * 1000))
                if res.pose_landmarks:
                    frames.append(Frame(
                        t=round(i / fps, 4),
                        landmarks=[Landmark(name=NAMES[j], x=round(p.x, 5), y=round(p.y, 5),
                                            z=round(p.z, 5), visibility=round(p.visibility, 4))
                                   for j, p in enumerate(res.pose_landmarks[0])],
                    ))
                i += 1
    finally:
        cap.release()
    if not frames:
        raise VideoUnreadable("no person detected in the clip")
    # contact_frame=None -> the backend's auto-detector picks the foot-speed peak.
    return LandmarkPayload(drill=drill, sport=sport, fps=fps, contact_frame=None, frames=frames)
