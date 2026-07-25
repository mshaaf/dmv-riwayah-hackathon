import os
import tempfile
from functools import lru_cache
from pathlib import Path
import yaml
from fastapi import FastAPI, Depends, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from . import clips
from .contracts import (LandmarkPayload, DescriptorPayload, FeedbackPayload, PlanRequest,
                        ChatRequest, SessionRequest, SessionCreated, ProgressPoint, DrillRow,
                        PlayerProfile, CuratedSession, VideoAnalysis, ClipRow)
from .descriptors import CONFIG_DIR, load_config, compute_descriptors
from .coach import generate_feedback, generate_plan, answer_question, RE_RECORD_NOTE
from .curation import assemble_sessions
from .llm import LLMProvider, get_provider
from .repository import Repository, FakeRepository

DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://localhost:3000,http://localhost:8000,null"

app = FastAPI(title="AI Soccer Coach")
app.add_middleware(CORSMiddleware,
                   allow_origins=os.environ.get("CORS_ORIGINS", DEFAULT_CORS_ORIGINS).split(","),
                   allow_methods=["*"], allow_headers=["*"])

def provider_dep() -> LLMProvider:
    return get_provider()

# ponytail: process-lifetime in-memory store; SupabaseRepository swaps in here
_repo = FakeRepository()

def repo_dep() -> Repository:
    return _repo

def _run_analysis(payload: LandmarkPayload,
                  provider: LLMProvider) -> tuple[DescriptorPayload, FeedbackPayload]:
    if not payload.frames or payload.fps <= 0:
        raise HTTPException(422, RE_RECORD_NOTE)
    cf = payload.contact_frame
    if cf is not None and not 0 <= cf < len(payload.frames):
        raise HTTPException(422, f"contact_frame {cf} out of range for {len(payload.frames)} frames")
    try:
        config = load_config(payload.drill)
    except FileNotFoundError:
        raise HTTPException(422, f"unknown drill: {payload.drill}")
    try:
        descriptor = compute_descriptors(payload, config)
    except (KeyError, IndexError):   # occluded/missing landmarks at the contact frame
        raise HTTPException(422, RE_RECORD_NOTE)
    feedback = generate_feedback(descriptor, provider)
    feedback.metrics = descriptor.metrics   # UI metric tiles
    return descriptor, feedback

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/analyze", response_model=FeedbackPayload)
def analyze(payload: LandmarkPayload, provider: LLMProvider = Depends(provider_dep)):
    return _run_analysis(payload, provider)[1]

MAX_UPLOAD_BYTES = 150 * 1024 * 1024   # phone clips are a few MB; this is a sanity ceiling

# Mobile Record: the phone uploads the clip, pose runs here (Expo Go can't run MediaPipe).
# Returns Contract A + C so the client renders the overlay and can POST /sessions to save.
@app.post("/analyze/video", response_model=VideoAnalysis)
def analyze_video(file: UploadFile = File(...), drill: str = Form("shooting_form"),
                  sport: str = Form("soccer"), handle: str = Form(""),
                  provider: LLMProvider = Depends(provider_dep)):
    from .video import VideoUnreadable, extract_landmarks   # optional extra: import on use
    suffix = Path(file.filename or "clip.mp4").suffix
    with tempfile.NamedTemporaryFile(suffix=suffix) as tmp:
        size = 0
        while chunk := file.file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_UPLOAD_BYTES:
                raise HTTPException(413, "clip too large — trim it to a few seconds")
            tmp.write(chunk)
        tmp.flush()
        try:
            payload = extract_landmarks(tmp.name, drill, sport)
        except VideoUnreadable as e:
            raise HTTPException(422, f"{e}. {RE_RECORD_NOTE}")
        except RuntimeError as e:                     # mediapipe/opencv not installed
            raise HTTPException(503, str(e))
        stored = clips.store(tmp.name, handle, suffix)   # kept until it ages out (see clips.py)
    return VideoAnalysis(payload=payload, feedback=_run_analysis(payload, provider)[1],
                         clip_url=f"/clips/{stored.name}",
                         clip_expires_at=clips.expires_at(stored))

@app.get("/clips", response_model=list[ClipRow])
def list_clips(handle: str):
    """A player's stored clips, newest first — re-watch a shot before it ages out."""
    return clips.listing(handle)

@app.post("/sessions", response_model=SessionCreated)
def create_session(req: SessionRequest, provider: LLMProvider = Depends(provider_dep),
                   repo: Repository = Depends(repo_dep)):
    descriptor, feedback = _run_analysis(req.payload, provider)   # 422s before any write
    user_id = repo.get_or_create_user(req.handle, req.level)
    session_id = repo.save_session(user_id, req.payload)
    repo.save_score(session_id, descriptor, feedback)
    return SessionCreated(session_id=session_id, feedback=feedback)

@app.get("/sessions")
def list_sessions(handle: str, repo: Repository = Depends(repo_dep)):
    return repo.list_sessions(handle)

@app.get("/progress", response_model=list[ProgressPoint])
def progress(handle: str, drill: str = "shooting_form", repo: Repository = Depends(repo_dep)):
    return repo.get_progress(handle, drill)

@app.post("/coach/plan")
def coach_plan(req: PlanRequest, provider: LLMProvider = Depends(provider_dep),
               repo: Repository = Depends(repo_dep)):
    plan = generate_plan(provider, req)
    if req.handle:
        repo.save_plan(repo.get_or_create_user(req.handle, req.level), req.focus, plan)
    return {"plan": plan}

@app.get("/plans")
def list_plans(handle: str, repo: Repository = Depends(repo_dep)):
    return repo.list_plans(handle)

@lru_cache   # static catalog: validate the YAML once per process
def _drill_catalog() -> tuple[DrillRow, ...]:
    with open(CONFIG_DIR / "drills.yaml") as fh:
        return tuple(DrillRow(**row) for row in yaml.safe_load(fh))

@app.get("/drills", response_model=list[DrillRow])
def drills(category: str | None = None):
    return [d for d in _drill_catalog() if category is None or d.category == category]

@app.post("/coach/chat")
def coach_chat(req: ChatRequest, provider: LLMProvider = Depends(provider_dep)):
    return {"reply": answer_question(provider, req.question, req.history, req.recovery)}

@app.get("/profile")
def get_profile(handle: str, repo: Repository = Depends(repo_dep)) -> PlayerProfile | None:
    stored = repo.get_profile(handle)
    return PlayerProfile(**stored) if stored else None

@app.put("/profile", response_model=PlayerProfile)
def put_profile(profile: PlayerProfile, repo: Repository = Depends(repo_dep)):
    repo.upsert_profile(profile.model_dump())
    return profile

# Curated homepage: no stored profile -> a sensible beginner default, never an error.
@app.get("/sessions/curated", response_model=list[CuratedSession])
def curated_sessions(handle: str, repo: Repository = Depends(repo_dep)):
    stored = repo.get_profile(handle)
    profile = PlayerProfile(**stored) if stored else PlayerProfile(handle=handle)
    return assemble_sessions(profile, _drill_catalog())

# Serve stored clips. Mounted last on purpose: the exact-path GET /clips route above is
# registered first, so it keeps winning over this prefix mount.
clips.CLIPS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/clips", StaticFiles(directory=clips.CLIPS_DIR), name="clips")
