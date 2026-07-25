# AI Soccer Coach — backend dev shortcuts. Run from backend/.  `make help` lists targets.
.DEFAULT_GOAL := help
SHELL := /bin/bash
PYTEST  := .venv/bin/pytest
UVICORN := .venv/bin/uvicorn
PP      := python3 -m json.tool
BASE  ?= http://localhost:8000
MODEL ?= qwen2.5:7b

.PHONY: help install model test run run-lan docs health analyze analyze-auto analyze-gate plan chat smoke smoke-e2e

help:  ## List available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | \
	  awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-13s\033[0m %s\n", $$1, $$2}'

install:  ## Create venv + install backend (editable) with dev deps
	python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"

model:  ## Pull the local LLM (one-time, ~4.7GB)
	ollama pull $(MODEL)

test:  ## Run the hermetic test suite (no model/network needed)
	$(PYTEST) -q

run:  ## Start the API server with reload (Ctrl-C to stop)
	$(UVICORN) app.main:app --reload

run-lan:  ## Same, but reachable from a phone on the same Wi-Fi (binds 0.0.0.0 — no auth, trusted networks only)
	@echo "API on http://$$(ipconfig getifaddr en0 2>/dev/null || hostname -I | awk '{print $$1}'):8000"
	$(UVICORN) app.main:app --reload --host 0.0.0.0

docs:  ## Open the interactive Swagger UI in a browser
	open $(BASE)/docs || xdg-open $(BASE)/docs

health:  ## GET /health
	curl -sS $(BASE)/health | $(PP)

analyze:  ## POST /analyze — manual-contact sample (calls the LLM)
	curl -sS -X POST $(BASE)/analyze -H 'content-type: application/json' \
	  --data @tests/fixtures/shot_clean.json | $(PP)

analyze-auto:  ## POST /analyze — synthetic clean shot, auto-detect, passes gate (calls the LLM)
	curl -sS -X POST $(BASE)/analyze -H 'content-type: application/json' \
	  --data @../spike/fixtures/synthetic_shot_clean.json | $(PP)

analyze-gate:  ## POST /analyze — low-visibility shot: confidence gate fires, NO LLM call
	curl -sS -X POST $(BASE)/analyze -H 'content-type: application/json' \
	  --data @../spike/fixtures/synthetic_shot_lowvis.json | $(PP)

plan:  ## POST /coach/plan   (override: make plan LEVEL=beginner FOCUS=passing DAYS=4)
	curl -sS -X POST $(BASE)/coach/plan -H 'content-type: application/json' \
	  -d '{"level":"$(or $(LEVEL),beginner)","focus":"$(or $(FOCUS),shooting)","days_per_week":$(or $(DAYS),3)}' | $(PP)

chat:  ## POST /coach/chat   (override: make chat Q="how do I curve a shot?")
	curl -sS -X POST $(BASE)/coach/chat -H 'content-type: application/json' \
	  -d '{"question":"$(or $(Q),how do I shoot harder?)"}' | $(PP)

smoke:  ## Run the full guided endpoint walkthrough (needs: make run + make model)
	@bash scripts/smoke.sh $(BASE)

smoke-e2e:  ## Replay fixture through analyze→save→progress (needs: make run)
	.venv/bin/python scripts/smoke_e2e.py $(BASE)
