#!/usr/bin/env python3
"""Parse AI_Soccer_Coach_Drill_Library.txt -> backend/app/config/drills.yaml.

Deterministic, re-runnable. The text carries name/tags/setup/steps/coaching/
progression and (via section headers) position or playing style. It does NOT
carry category / difficulty / duration / equipment — those are inferred here by
simple rules and MUST be human-reviewed (position/style carry the real weight).

Usage: python -m scripts.import_library   (from backend/, writes drills.yaml)
Run with --check to parse + validate without writing.
"""
import re
import sys
from pathlib import Path

import yaml
from app.contracts import DrillRow

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "AI_Soccer_Coach_Drill_Library.txt"
OUT = Path(__file__).resolve().parents[1] / "app" / "config" / "drills.yaml"

POSITION = {  # header keyword -> canonical position
    "GOALKEEPER": "goalkeeper", "CENTER BACK": "center_back",
    "FULLBACK": "fullback", "WING BACK": "fullback",
    "DEFENSIVE MID": "def_mid", "CENTRAL MID": "central_mid",
    "ATTACKING MID": "att_mid", "WINGER": "winger",
    "STRIKER": "striker", "CENTER FORWARD": "striker",
}
STYLE = {"TIKI": "tiki_taka", "GEGEN": "gegenpressing",
         "BRAZIL": "brazilian", "SAMBA": "brazilian",
         "DIRECT": "direct", "COUNTER": "direct"}

# Category inference: first keyword hit wins, so order most-specific first.
CATEGORY_KEYWORDS = [
    ("shooting", ["strike", "shot", "shoot", "finish", "volley", "penalty", "header", "1v1 finish"]),
    ("first_touch", ["first touch", "receiv", "cushion", "trap", "body shape", "hold-up", "hold up"]),
    ("passing", ["pass", "cross", "distribution", "diagonal", "switch", "wall pass",
                 "one-two", "one touch", "through ball", "chip", "throw", "rondo", "combo", "combination"]),
    ("ball_control", ["dribbl", "turn", "step-over", "stepover", "elastico", "mastery",
                      "carry", "cruyff", "feint", "drag", "juggl", "futsal", "maze",
                      "carioca", "fig-8", "figure", "quick-feet", "quick feet", "ball control"]),
    ("agility", ["sprint", "shuffle", "footwork", "burst", "cut", "ladder", "reaction",
                 "jockey", "overlap", "angle", "reflex", "run", "shuttle", "movement"]),
    ("conditioning", ["endurance", "stamina", "box-to-box", "circuit", "interval",
                      "fitness", "press", "transition", "recovery", "game"]),
]
EQUIPMENT_KEYWORDS = ["ball", "cone", "wall", "partner", "goal", "ladder",
                      "rebounder", "mat", "marker", "hurdle"]
DUR_LONG = ["game", "rondo", "circuit", "endurance", "stamina", "shuttle", "grid", "transition"]
DUR_SHORT = ["juggl", "tap", "quick", "burst", "mastery", "footwork"]

SEP = re.compile(r"^[─—-]{6,}\s*$")            # divider rules (any dash run)
TITLE = re.compile(r"^(\d+)\.\s+(.+)$")        # 0-indent numbered title
STEP = re.compile(r"^\s+\d+\.\s+(.*)$")        # indented numbered instruction
LABELS = ("Setup:", "Instructions:", "Key Coaching Points:", "Progression:", "Tags:")


def _slug(s: str) -> str:
    return re.sub(r"_+", "_", re.sub(r"[^a-z0-9]+", "_", s.lower())).strip("_")


def _infer_category(text: str) -> str:
    t = text.lower()
    for cat, kws in CATEGORY_KEYWORDS:
        if any(k in t for k in kws):
            return cat
    return "ball_control"   # sensible technical default; flagged for review


def _infer_duration(text: str) -> int:
    t = text.lower()
    if any(k in t for k in DUR_LONG):
        return 15
    if any(k in t for k in DUR_SHORT):
        return 8
    return 10


def _infer_equipment(setup: str) -> list[str]:
    t = setup.lower()
    out = []
    for kw in EQUIPMENT_KEYWORDS:
        if kw in t:
            out.append("cones" if kw == "cone" else kw)
    return out


def _header(line: str, mode: str) -> str | None:
    """A 0-indent all-caps section name -> canonical position/style, else None."""
    if not line or line[0].isspace() or SEP.match(line) or TITLE.match(line):
        return None
    head = line.split("(")[0].strip()
    if not head or head != head.upper() or head.startswith("PHILOSOPHY") or ":" in head:
        return None
    table = POSITION if mode == "position" else STYLE
    for kw, canon in table.items():
        if kw in head:
            return canon
    return None


def parse(text: str) -> list[dict]:
    lines = text.splitlines()
    mode = "position"          # SECTION 1 first
    current = None             # canonical position/style
    drills: list[dict] = []
    cur: dict | None = None
    field = None               # which label block we're accumulating
    buf: list[str] = []

    def flush_field():
        nonlocal buf
        if cur is None or field is None:
            buf = []
            return
        joined = " ".join(x.strip() for x in buf if x.strip())
        if field == "Setup:":
            cur["setup"] = joined
        elif field == "Progression:":
            cur["progression"] = joined
        elif field == "Instructions:":
            cur["steps"] = _numbered(buf)
        elif field == "Key Coaching Points:":
            cur["coaching_points"] = [re.sub(r"^[-•]\s*", "", x.strip())
                                      for x in buf if x.strip().startswith(("-", "•"))]
        buf = []

    def _numbered(block: list[str]) -> list[str]:
        steps, acc = [], ""
        for ln in block:
            m = STEP.match(ln)
            if m:
                if acc:
                    steps.append(acc.strip())
                acc = m.group(1)
            elif ln.strip() and acc:
                acc += " " + ln.strip()
        if acc:
            steps.append(acc.strip())
        return steps

    for line in lines:
        if "SECTION 2" in line:
            mode = "style"
        if line.startswith("SUMMARY TABLE") or line.startswith("END OF"):
            break

        h = _header(line, mode)
        if h:
            flush_field()
            current = h
            field = None
            continue

        m = TITLE.match(line)
        if m:                                  # new drill
            flush_field()
            if cur:
                drills.append(cur)
            name = re.sub(r"\[[^\]]*\]", "", m.group(2)).strip()   # drop [HERO DRILL] etc.
            cur = {"_num": int(m.group(1)), "name": name.title(),
                   ("style" if mode == "style" else "position"): current}
            field, buf = None, []
            continue

        stripped = line.strip()
        if stripped in LABELS or any(stripped.startswith(l) for l in LABELS):
            flush_field()
            field = next(l for l in LABELS if stripped.startswith(l))
            if field == "Tags:" and cur is not None:
                cur["tags"] = [t.lower() for t in re.findall(r"\[(\w+)\]", stripped)]
                field = None
            continue

        if SEP.match(line):
            continue
        if field:
            buf.append(line)

    flush_field()
    if cur:
        drills.append(cur)
    return [_finalize(d) for d in drills]


def _finalize(d: dict) -> dict:
    infer_text = d["name"] + " " + " ".join(d.get("coaching_points", []))
    prefix = d.get("position") or d.get("style") or "drill"
    row = {
        "id": f"{prefix}_{_slug(d['name'])}",
        "category": _infer_category(infer_text),
        "name": d["name"],
        "position": d.get("position"),
        "style": d.get("style"),
        "difficulty": "intermediate",                       # review
        "duration_min": _infer_duration(infer_text),        # review
        "tags": d.get("tags", []),
        "equipment": _infer_equipment(d.get("setup", "")),
        "setup": d.get("setup"),
        "steps": d.get("steps", []),
        "coaching_points": d.get("coaching_points", []),
        "progression": d.get("progression"),
        "metric_focus": None,                               # review: re-attach shooting metrics
    }
    return {k: v for k, v in row.items() if v is not None}


def main(write: bool = True) -> list[DrillRow]:
    rows = parse(SRC.read_text())
    # Ensure unique ids (slug collisions get a numeric suffix).
    seen: dict[str, int] = {}
    for r in rows:
        if r["id"] in seen:
            seen[r["id"]] += 1
            r["id"] = f"{r['id']}_{seen[r['id']]}"
        else:
            seen[r["id"]] = 1
    validated = [DrillRow(**r) for r in rows]               # raises on any bad row
    assert len(validated) == 80, f"expected 80 drills, parsed {len(validated)}"
    assert len({r.id for r in validated}) == 80, "duplicate ids"
    if write:
        header = ("# Drill catalog — imported from AI_Soccer_Coach_Drill_Library.txt by\n"
                  "# scripts/import_library.py. category/difficulty/duration/equipment are\n"
                  "# INFERRED heuristically — review and correct. Re-run to regenerate.\n")
        OUT.write_text(header + yaml.safe_dump(rows, sort_keys=False, allow_unicode=True, width=100))
    return validated


if __name__ == "__main__":
    v = main(write="--check" not in sys.argv)
    from collections import Counter
    print(f"parsed {len(v)} drills")
    print("by category:", dict(Counter(r.category for r in v)))
    print("by position:", dict(Counter(r.position for r in v if r.position)))
    print("by style:   ", dict(Counter(r.style for r in v if r.style)))
