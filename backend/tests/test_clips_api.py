"""Clip retention: stored on upload, listed per handle, swept once past the window."""
import time
import pytest
from fastapi.testclient import TestClient
from app import clips
from app.main import app


@pytest.fixture(autouse=True)
def _tmp_clips(tmp_path, monkeypatch):
    monkeypatch.setattr(clips, "CLIPS_DIR", tmp_path)
    yield
    app.dependency_overrides.clear()

def _write(handle="mike", age_days=0.0):
    p = clips.store(__file__, handle)          # any file will do; contents are irrelevant here
    if age_days:
        old = time.time() - age_days * 86400
        import os
        os.utime(p, (old, old))
    return p


def test_listing_is_per_handle_and_newest_first():
    _write("mike"); time.sleep(0.01); newest = _write("mike"); _write("someone_else")
    rows = clips.listing("mike")
    assert len(rows) == 2                      # the other handle's clip stays out of it
    assert rows[0]["url"] == f"/clips/{newest.name}"
    assert rows[0]["expires_at"] > rows[0]["created_at"]

def test_purge_drops_clips_past_retention_only():
    fresh = _write("mike", age_days=1)
    stale = _write("mike", age_days=clips.RETENTION_DAYS + 1)
    assert clips.purge() == 1
    assert fresh.exists() and not stale.exists()

def test_handle_cannot_escape_the_clips_folder():
    p = clips.store(__file__, "../../etc/evil")
    assert p.parent == clips.CLIPS_DIR         # traversal stripped, not honored
    assert clips.listing("../../etc/evil")     # still findable under its sanitized name

def test_clips_endpoint_lists_stored_clips():
    _write("mike")
    r = TestClient(app).get("/clips", params={"handle": "mike"})
    assert r.status_code == 200
    assert r.json()[0]["url"].startswith("/clips/")     # exact route wins over the static mount
