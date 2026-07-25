-- 0001_init.sql — AI Soccer Coach data layer
-- Tables: users (profile), sessions, scores, plans + a progress view.
-- Storing descriptor_json + overall_score per session is what powers the
-- cross-session progress trend (the product moat).
--
-- v1 identity is handle-based (no Supabase Auth yet); the FastAPI backend is the
-- only writer and connects with the SERVICE-ROLE key. When real auth is wired,
-- set users.id = auth.uid() and turn on the policies in 0002_rls.sql.

create extension if not exists pgcrypto;  -- gen_random_uuid() (built-in on PG13+, harmless here)

-- ── users (lightweight profile) ───────────────────────────────────────────────
create table if not exists public.users (
  id         uuid primary key default gen_random_uuid(),
  handle     text unique not null,
  level      text not null default 'beginner'
               check (level in ('beginner', 'intermediate', 'advanced')),
  created_at timestamptz not null default now()
);

-- ── sessions (one recording) ──────────────────────────────────────────────────
create table if not exists public.sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.users (id) on delete cascade,
  drill         text not null,
  sport         text not null default 'soccer',
  video_ref     text,                          -- optional Storage path; landmarks are the source of truth
  landmark_json jsonb not null,                -- contract A, stored verbatim
  created_at    timestamptz not null default now()
);
create index if not exists sessions_user_created_idx
  on public.sessions (user_id, created_at desc);

-- ── scores (the analyzed result for a session) ────────────────────────────────
create table if not exists public.scores (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.sessions (id) on delete cascade,
  overall_score   int  not null check (overall_score between 0 and 100),
  descriptor_json jsonb not null,              -- contract B, stored verbatim
  feedback_json   jsonb not null,              -- contract C, stored verbatim
  created_at      timestamptz not null default now()
);
create index if not exists scores_session_idx on public.scores (session_id);

-- ── plans (generated weekly practice plans) ──────────────────────────────────
create table if not exists public.plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  drill_focus text not null,
  plan_text   text not null,
  created_at  timestamptz not null default now()
);
create index if not exists plans_user_created_idx
  on public.plans (user_id, created_at desc);

-- ── progress view (the trend: score over time per user + drill) ───────────────
create or replace view public.progress as
  select s.user_id,
         s.drill,
         s.created_at,
         sc.overall_score,
         sc.descriptor_json
  from public.sessions s
  join public.scores sc on sc.session_id = s.id
  order by s.user_id, s.drill, s.created_at;
