"""Rule-based curated-session assembly: profile -> a few ready-made sessions.

Position leads the drill-category mix, the player's main goal boosts one category,
and level filters difficulty. Pure and deterministic (no randomness) so the output
is testable and stable. All drills are outfield technique — goalkeeper has no
GK-specific drills yet, so its mix falls back to the athletic/distribution overlap.
"""
from .contracts import CuratedSession, DrillRow, PlayerProfile

# Position leads: ordered category emphasis. GK -> outfield fallback (no GK drills).
POSITION_MIX = {
    "forward":    ["shooting", "first_touch", "agility"],
    "midfielder": ["passing", "ball_control", "conditioning"],
    "defender":   ["passing", "conditioning", "agility"],
    "goalkeeper": ["agility", "first_touch", "passing", "conditioning"],
}
GOAL_CATEGORY = {"finishing": "shooting", "first_touch": "first_touch",
                 "passing": "passing", "dribbling": "ball_control", "fitness": "conditioning"}
GOAL_LABEL = {"finishing": "Finishing", "first_touch": "First touch",
              "passing": "Passing", "dribbling": "Dribbling", "fitness": "Fitness"}
POSITION_LABEL = {"goalkeeper": "Goalkeeper", "defender": "Defender",
                  "midfielder": "Midfielder", "forward": "Forward"}
LEVEL_ORDER = ["beginner", "intermediate", "advanced"]
# Warm-up (control/touch) first, high-intensity (shooting/conditioning) last.
INTENSITY = {"ball_control": 0, "first_touch": 1, "passing": 2,
             "agility": 3, "shooting": 4, "conditioning": 5}


def _drills_for(catalog, category: str, level: str) -> list[DrillRow]:
    """Drills in a category, best-fit-level first (widen to adjacent if thin), then shorter."""
    want = LEVEL_ORDER.index(level)
    ds = [d for d in catalog if d.category == category]
    return sorted(ds, key=lambda d: (abs(LEVEL_ORDER.index(d.difficulty) - want),
                                     d.duration_min, d.id))


def _assemble(catalog, categories: list[str], level: str, n_max: int = 4) -> list[DrillRow]:
    """Round-robin one drill per category (in order, wrapping) until n_max drills."""
    pools = {c: _drills_for(catalog, c, level) for c in categories}
    at = {c: 0 for c in categories}
    chosen: list[DrillRow] = []
    used: set[str] = set()
    while len(chosen) < n_max:
        progressed = False
        for c in categories:
            if len(chosen) >= n_max:
                break
            while at[c] < len(pools[c]) and pools[c][at[c]].id in used:
                at[c] += 1
            if at[c] >= len(pools[c]):
                continue
            chosen.append(pools[c][at[c]])
            used.add(pools[c][at[c]].id)
            at[c] += 1
            progressed = True
        if not progressed:
            break
    chosen.sort(key=lambda d: INTENSITY[d.category])
    return chosen


def _shortest(catalog, categories: list[str], level: str, n: int) -> list[DrillRow]:
    """The n shortest level-appropriate drills across the mix — a genuinely quick session."""
    pool = {d.id: d for c in categories for d in _drills_for(catalog, c, level)}.values()
    want = LEVEL_ORDER.index(level)
    picked = sorted(pool, key=lambda d: (abs(LEVEL_ORDER.index(d.difficulty) - want),
                                         d.duration_min, d.id))[:n]
    return sorted(picked, key=lambda d: INTENSITY[d.category])


def assemble_sessions(profile: PlayerProfile, catalog) -> list[CuratedSession]:
    pos_mix = POSITION_MIX[profile.position]
    goal_cat = GOAL_CATEGORY[profile.main_goal]
    goal_first = [goal_cat] + [c for c in pos_mix if c != goal_cat]

    variants = [
        ("your_game", f"Your {POSITION_LABEL[profile.position]} session",
         f"{POSITION_LABEL[profile.position]} focus · {profile.level}",
         _assemble(catalog, pos_mix, profile.level, n_max=3)),
        ("goal_focus", f"{GOAL_LABEL[profile.main_goal]} focus",
         f"your goal · {profile.level}",
         _assemble(catalog, goal_first, profile.level, n_max=3)),
        ("quick_hit", "Quick hit", "short & sharp",
         _shortest(catalog, pos_mix, profile.level, 2)),
    ]
    return [CuratedSession(id=i, title=t, subtitle=s,
                           est_min=sum(d.duration_min for d in ds), drills=ds)
            for i, t, s, ds in variants]
