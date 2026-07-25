"""Grow config/drills.yaml toward the target counts with the configured LLM.

Usage: .venv/bin/python scripts/gen_drills.py [category ...]
Generated rows are appended for HUMAN REVIEW — read the diff before committing.
"""
import json
import re
import sys
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).parent.parent))
from app.contracts import DrillRow                      # noqa: E402
from app.descriptors import CONFIG_DIR                  # noqa: E402
from app.llm import get_provider                        # noqa: E402

TARGETS = {"shooting": 30, "ball_control": 44, "passing": 26,
           "first_touch": 19, "agility": 21, "conditioning": 12}
BATCH = 5   # ponytail: small batches keep local-LLM JSON parseable; raise if your model is reliable

SYSTEM = ("You are a UEFA-licensed youth soccer coach writing a drill library. "
          "Reply with ONLY a JSON array of drill objects, no prose.")

PROMPT = """Write {n} soccer drills for the category "{category}", for solo or pairs training.
Each object needs exactly these keys:
id (snake_case, prefixed "{prefix}_"), category ("{category}"), name, duration_min (int),
difficulty ("beginner"|"intermediate"|"advanced"), equipment (list of strings),
steps (2-4 strings, imperative), coaching_points (1-2 strings).
Do not reuse these ids: {existing}"""


def main() -> None:
    path = CONFIG_DIR / "drills.yaml"
    rows = yaml.safe_load(path.read_text())
    provider = get_provider()
    categories = sys.argv[1:] or list(TARGETS)

    for cat in categories:
        prefix = "".join(w[0] for w in cat.split("_")) if "_" in cat else cat[:2]
        while (have := [r for r in rows if r["category"] == cat]) and len(have) < TARGETS[cat]:
            n = min(BATCH, TARGETS[cat] - len(have))
            reply = provider.chat(SYSTEM, [{"role": "user", "content": PROMPT.format(
                n=n, category=cat, prefix=prefix,
                existing=", ".join(r["id"] for r in have))}])
            match = re.search(r"\[.*\]", reply, re.DOTALL)
            if not match:
                print(f"  {cat}: unparseable reply, retrying")
                continue
            try:
                batch = [DrillRow(**row) for row in json.loads(match.group())]
            except Exception as e:   # bad row -> drop the batch, ask again
                print(f"  {cat}: invalid batch ({e}), retrying")
                continue
            fresh = [d for d in batch if d.id not in {r["id"] for r in rows}]
            rows.extend(d.model_dump(exclude_none=True) for d in fresh)
            print(f"  {cat}: {len(have) + len(fresh)}/{TARGETS[cat]}")

    path.write_text(yaml.safe_dump(rows, sort_keys=False, allow_unicode=True))
    print(f"Wrote {len(rows)} drills to {path} — review the diff before committing.")


if __name__ == "__main__":
    main()
