from typing import Literal, Optional, Union
from pydantic import BaseModel

# --- A. Landmark JSON: browser -> backend ---
class Landmark(BaseModel):
    name: str
    x: float
    y: float
    z: float
    visibility: float

class Frame(BaseModel):
    t: float
    landmarks: list[Landmark]

class LandmarkPayload(BaseModel):
    drill: str
    sport: str = "soccer"
    fps: int
    contact_frame: Optional[int] = None
    frames: list[Frame]

# --- B. Descriptor JSON: backend -> LLM (and stored) ---
class Metric(BaseModel):
    value: Union[float, str]
    ideal: str
    status: Literal["low", "ok", "high"]

class DescriptorPayload(BaseModel):
    drill: str
    sport: str = "soccer"
    contact_frame: int
    confidence: float
    metrics: dict[str, Metric]

# --- C. Feedback JSON: LLM -> backend -> browser ---
class Cue(BaseModel):
    issue: str
    fix: str
    drill: str

class FeedbackPayload(BaseModel):
    overall_score: int
    headline: str
    cues: list[Cue]
    confidence_note: Optional[str] = None
    # UI metric tiles; populated by the API, never by the LLM.
    metrics: Optional[dict[str, Metric]] = None

# --- Drill catalog: static content, served by GET /drills ---
class DrillRow(BaseModel):
    id: str
    category: Literal["shooting", "ball_control", "passing",
                      "first_touch", "agility", "conditioning"]
    name: str
    duration_min: int
    difficulty: Literal["beginner", "intermediate", "advanced"]
    equipment: list[str] = []
    steps: list[str]
    coaching_points: list[str]
    metric_focus: Optional[str] = None   # ties a drill to a metric key, e.g. knee_flexion_at_contact
    # Library taxonomy (additive): a drill belongs to a position OR a playing style.
    position: Optional[Literal["goalkeeper", "center_back", "fullback", "def_mid",
                               "central_mid", "att_mid", "winger", "striker"]] = None
    style: Optional[Literal["tiki_taka", "gegenpressing", "brazilian", "direct"]] = None
    tags: list[str] = []                 # subset of {solo, pair, team, cv, hero}
    setup: Optional[str] = None
    progression: Optional[str] = None

# --- Recovery summary: derived on-device from HealthKit, rides transiently in coach
#     requests (never stored — raw health records stay on the phone). ---
class RecoverySummary(BaseModel):
    band: Literal["green", "amber", "red"]
    score: int
    sleep_hours: Optional[float] = None
    resting_hr: Optional[int] = None
    hrv_ms: Optional[float] = None
    workout_min: Optional[int] = None
    measured_at: Optional[str] = None

# --- API request bodies ---
class PlanRequest(BaseModel):
    level: str
    focus: str
    days_per_week: int = 3
    handle: Optional[str] = None   # supplied -> plan is persisted
    recovery: Optional[RecoverySummary] = None

class ChatRequest(BaseModel):
    question: str
    history: list[dict] = []
    recovery: Optional[RecoverySummary] = None

# --- Plan-2 persistence shapes (additive; contracts A/B/C untouched) ---
class SessionRequest(BaseModel):
    handle: str
    level: str = "beginner"
    payload: LandmarkPayload

class SessionCreated(BaseModel):
    session_id: str
    feedback: FeedbackPayload

class ProgressPoint(BaseModel):
    created_at: str
    overall_score: int

# --- Player profile + curated sessions (additive; keyed by handle) ---
Position = Literal["goalkeeper", "defender", "midfielder", "forward"]
Level = Literal["beginner", "intermediate", "advanced"]
Goal = Literal["finishing", "first_touch", "passing", "dribbling", "fitness"]

class PlayerProfile(BaseModel):
    handle: str
    display_name: str = ""
    position: Position = "midfielder"
    level: Level = "beginner"
    main_goal: Goal = "passing"

class CuratedSession(BaseModel):
    id: str
    title: str
    subtitle: str
    est_min: int
    drills: list[DrillRow]

# --- Video upload (mobile Record): server extracts pose, returns A + C together
# so the client can render the analysis and still save the session with the payload.
class VideoAnalysis(BaseModel):
    payload: LandmarkPayload
    feedback: FeedbackPayload
    clip_url: Optional[str] = None          # path under /clips, kept for the retention window
    clip_expires_at: Optional[str] = None   # ISO-8601; the clip is deleted after this

class ClipRow(BaseModel):
    url: str
    created_at: str
    expires_at: str
    size_bytes: int
