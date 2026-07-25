#!/usr/bin/env bash
# Full endpoint walkthrough for the AI Soccer Coach backend.
# Usage:  bash scripts/smoke.sh [BASE_URL]      (default http://localhost:8000)
# Run from the backend/ directory. Needs the server running (`make run`) and,
# for the LLM-backed calls, Ollama up with the model (`make model`).
set -uo pipefail
BASE="${1:-http://localhost:8000}"
PP="python3 -m json.tool"
hr() { printf '\n\033[1;36m== %s ==\033[0m\n' "$1"; }

if ! curl -sS -o /dev/null "$BASE/health" 2>/dev/null; then
  echo "Server not reachable at $BASE — start it first with:  make run"
  exit 1
fi

hr "1. GET /health  (no model needed)"
curl -sS "$BASE/health" | $PP

hr "2. POST /analyze — manual contact frame, full confidence (calls the LLM)"
curl -sS -X POST "$BASE/analyze" -H 'content-type: application/json' \
  --data @tests/fixtures/shot_clean.json | $PP

hr "3. POST /analyze — auto-detected contact, passes the confidence gate (calls the LLM)"
curl -sS -X POST "$BASE/analyze" -H 'content-type: application/json' \
  --data @../spike/fixtures/synthetic_shot_clean.json | $PP

hr "4. POST /analyze — LOW visibility: gate fires, returns re-record note, NO LLM call (instant)"
curl -sS -X POST "$BASE/analyze" -H 'content-type: application/json' \
  --data @../spike/fixtures/synthetic_shot_lowvis.json | $PP

hr "5. POST /coach/plan — weekly practice plan (calls the LLM)"
curl -sS -X POST "$BASE/coach/plan" -H 'content-type: application/json' \
  -d '{"level":"beginner","focus":"shooting","days_per_week":4}' | $PP

hr "6. POST /coach/chat — technique Q&A (calls the LLM)"
curl -sS -X POST "$BASE/coach/chat" -H 'content-type: application/json' \
  -d '{"question":"how do I shoot harder?"}' | $PP

printf '\n\033[1;32mWalkthrough complete.\033[0m\n'
