-- seed.sql — optional demo data so you can test queries immediately. Safe to re-run.
insert into public.users (handle, level)
values ('demo', 'beginner')
on conflict (handle) do nothing;
