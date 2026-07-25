from datetime import datetime, timezone
from typing import Protocol
from uuid import uuid4

from .contracts import DescriptorPayload, FeedbackPayload, LandmarkPayload, ProgressPoint


class Repository(Protocol):
    """Persistence seam — SupabaseRepository implements this."""
    def get_or_create_user(self, handle: str, level: str = "beginner") -> str: ...
    def save_session(self, user_id: str, payload: LandmarkPayload) -> str: ...
    def save_score(self, session_id: str, descriptor: DescriptorPayload,
                   feedback: FeedbackPayload) -> str: ...
    def list_sessions(self, handle: str) -> list[dict]: ...
    def get_progress(self, handle: str, drill: str) -> list[ProgressPoint]: ...
    def save_plan(self, user_id: str, drill_focus: str, plan_text: str) -> str: ...
    def list_plans(self, handle: str) -> list[dict]: ...
    def get_profile(self, handle: str) -> dict | None: ...
    def upsert_profile(self, profile: dict) -> None: ...


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class FakeRepository:
    """In-memory Repository — the default until SUPABASE_* env exists."""

    def __init__(self):
        self._users: dict[str, str] = {}   # handle -> user_id
        self._sessions: list[dict] = []    # appended chronologically
        self._scores: dict[str, dict] = {} # session_id -> score row
        self._plans: list[dict] = []
        self._profiles: dict[str, dict] = {}  # handle -> PlayerProfile dict

    def get_or_create_user(self, handle: str, level: str = "beginner") -> str:
        if handle not in self._users:
            self._users[handle] = str(uuid4())
        return self._users[handle]

    def save_session(self, user_id: str, payload: LandmarkPayload) -> str:
        session_id = str(uuid4())
        self._sessions.append({
            "id": session_id, "user_id": user_id, "drill": payload.drill,
            "sport": payload.sport, "landmark_json": payload.model_dump(),
            "created_at": _now()})
        return session_id

    def save_score(self, session_id: str, descriptor: DescriptorPayload,
                   feedback: FeedbackPayload) -> str:
        score_id = str(uuid4())
        self._scores[session_id] = {
            "id": score_id, "session_id": session_id,
            "overall_score": feedback.overall_score,
            "descriptor_json": descriptor.model_dump(),
            "feedback_json": feedback.model_dump()}
        return score_id

    def _user_id(self, handle: str) -> str | None:
        return self._users.get(handle)

    def list_sessions(self, handle: str) -> list[dict]:
        # Slim rows for the UI (no landmark_json blob); overall_score feeds XP/skill bars.
        uid = self._user_id(handle)
        if not uid:
            return []
        return [{"id": s["id"], "drill": s["drill"], "created_at": s["created_at"],
                 "overall_score": self._scores.get(s["id"], {}).get("overall_score")}
                for s in reversed(self._sessions) if s["user_id"] == uid]

    def get_progress(self, handle: str, drill: str) -> list[ProgressPoint]:
        uid = self._user_id(handle)
        if not uid:
            return []
        return [ProgressPoint(created_at=s["created_at"],
                              overall_score=self._scores[s["id"]]["overall_score"])
                for s in self._sessions
                if s["user_id"] == uid and s["drill"] == drill and s["id"] in self._scores]

    def save_plan(self, user_id: str, drill_focus: str, plan_text: str) -> str:
        plan_id = str(uuid4())
        self._plans.append({"id": plan_id, "user_id": user_id, "drill_focus": drill_focus,
                            "plan_text": plan_text, "created_at": _now()})
        return plan_id

    def list_plans(self, handle: str) -> list[dict]:
        uid = self._user_id(handle)
        return [p for p in reversed(self._plans) if p["user_id"] == uid] if uid else []

    def get_profile(self, handle: str) -> dict | None:
        return self._profiles.get(handle)

    def upsert_profile(self, profile: dict) -> None:
        self.get_or_create_user(profile["handle"], profile.get("level", "beginner"))
        self._profiles[profile["handle"]] = profile
