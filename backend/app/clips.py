"""Uploaded shot clips, kept for a short window so a player can re-watch their own shots.

The clip already crosses the wire for pose extraction (see video.py), so keeping it for
a few days costs nothing extra. It is *not* permanent storage: every upload sweeps out
anything past the retention window, so the folder can't grow without bound.

No auth in v1 — a clip URL is unguessable but public. Fine for local dev; a deploy needs
signed URLs (or Supabase Storage) before real users' video lands here.
"""
import os
import re
import shutil
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

CLIPS_DIR = Path(os.environ.get("CLIPS_DIR", Path(__file__).parent.parent / "clips"))
RETENTION_DAYS = int(os.environ.get("CLIP_RETENTION_DAYS", "7"))

_SAFE = re.compile(r"[^a-z0-9_-]")


def _safe_handle(handle: str) -> str:
    """Handles reach the filesystem — strip anything that isn't plainly a name."""
    return _SAFE.sub("", handle.lower())[:32] or "anon"


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec="seconds")


def purge(now: float | None = None) -> int:
    """Delete clips past the retention window. Called on every upload — no cron needed."""
    if not CLIPS_DIR.exists():
        return 0
    cutoff = (now or time.time()) - RETENTION_DAYS * 86400
    gone = 0
    for f in CLIPS_DIR.iterdir():
        if f.is_file() and f.stat().st_mtime < cutoff:
            f.unlink()
            gone += 1
    return gone


def store(src: str | Path, handle: str, suffix: str = ".mp4") -> Path:
    """Copy an uploaded clip into the retention folder under an unguessable name."""
    CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    purge()
    dest = CLIPS_DIR / f"{_safe_handle(handle)}__{uuid4().hex}{suffix or '.mp4'}"
    shutil.copyfile(src, dest)
    return dest


def expires_at(path: Path) -> str:
    return _iso(path.stat().st_mtime + RETENTION_DAYS * 86400)


def listing(handle: str) -> list[dict]:
    """A player's stored clips, newest first, with when each one disappears."""
    purge()
    prefix = f"{_safe_handle(handle)}__"
    files = [f for f in CLIPS_DIR.iterdir() if f.is_file() and f.name.startswith(prefix)] \
        if CLIPS_DIR.exists() else []
    files.sort(key=lambda f: f.stat().st_mtime, reverse=True)
    return [{"url": f"/clips/{f.name}",
             "created_at": _iso(f.stat().st_mtime),
             "expires_at": expires_at(f),
             "size_bytes": f.stat().st_size} for f in files]
