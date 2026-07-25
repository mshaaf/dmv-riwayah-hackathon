-- 0003_profile_fields.sql — player profile fields on users.
-- Powers personalization (display_name) and rule-based curated sessions
-- (position leads the drill mix, main_goal boosts a category). `level` already
-- exists from 0001_init.sql. Additive; the FastAPI backend upserts these.

alter table public.users
  add column if not exists display_name text not null default '',
  add column if not exists position text not null default 'midfielder'
    check (position in ('goalkeeper', 'defender', 'midfielder', 'forward')),
  add column if not exists main_goal text not null default 'passing'
    check (main_goal in ('finishing', 'first_touch', 'passing', 'dribbling', 'fitness'));
