#!/usr/bin/env python3
"""Replay a fixture through analyze -> save -> progress against a live backend.

Usage: python scripts/smoke_e2e.py [base_url]   (default http://localhost:8000)
Needs `make run` up. Calls the real LLM, so allow ~30s. Not part of the pytest suite.
"""
import json
import pathlib
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000").rstrip("/")
HANDLE = "smoke-e2e"
FIXTURE = json.loads(
    (pathlib.Path(__file__).parent.parent / "tests/fixtures/shot_clean.json").read_text())


def call(method: str, path: str, body=None):
    req = urllib.request.Request(
        BASE + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:   # real LLM: slow != failure
            return json.load(resp)
    except urllib.error.HTTPError as e:
        sys.exit(f"FAIL {method} {path}: HTTP {e.code} — {e.read().decode()[:200]}")
    except OSError as e:
        sys.exit(f"FAIL {method} {path}: backend unreachable ({e}) — is `make run` up at {BASE}?")


before = len(call("GET", f"/progress?handle={HANDLE}"))

feedback = call("POST", "/analyze", FIXTURE)
assert "overall_score" in feedback, f"analyze returned no score: {feedback}"

created = call("POST", "/sessions", {"handle": HANDLE, "payload": FIXTURE})
assert "session_id" in created, f"sessions returned no id: {created}"

after = call("GET", f"/progress?handle={HANDLE}")
assert len(after) == before + 1, f"progress didn't grow: {before} -> {len(after)}"
assert after[-1]["overall_score"] == created["feedback"]["overall_score"], \
    f"latest progress point {after[-1]} != saved score {created['feedback']['overall_score']}"

print(f"OK analyze->save->progress · analyze score {feedback['overall_score']} · "
      f"session {created['session_id'][:8]} · progress {before}->{len(after)}")
