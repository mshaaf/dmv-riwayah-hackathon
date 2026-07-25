-- 0002_rls.sql — Row-Level Security
--
-- v1 posture: the browser NEVER talks to Supabase directly — it goes through the
-- FastAPI backend, which uses the SERVICE-ROLE key. The service role BYPASSES RLS.
-- So we enable RLS as a secure default (deny-all for the anon/authenticated roles),
-- which means a leaked anon key cannot read or write anything. The backend still works.
--
-- Future (when the browser talks to Supabase directly with a user JWT, and
-- users.id = auth.uid()): uncomment the per-user policies below to scope every
-- row to its owner.

alter table public.users    enable row level security;
alter table public.sessions enable row level security;
alter table public.scores   enable row level security;
alter table public.plans    enable row level security;

-- ── Future per-user policies (require users.id = auth.uid()) ───────────────────
-- create policy "users: self" on public.users
--   for all using (id = auth.uid()) with check (id = auth.uid());
--
-- create policy "sessions: owner" on public.sessions
--   for all using (user_id = auth.uid()) with check (user_id = auth.uid());
--
-- create policy "scores: via owned session" on public.scores
--   for all using (exists (
--     select 1 from public.sessions s
--     where s.id = scores.session_id and s.user_id = auth.uid()));
--
-- create policy "plans: owner" on public.plans
--   for all using (user_id = auth.uid()) with check (user_id = auth.uid());
