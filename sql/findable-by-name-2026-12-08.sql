-- ─── Being found by name ────────────────────────────────────────────────
-- Run me BEFORE deploying feat/people-search. Safe to run twice.
-- users.findable_by_name: whether somebody you have never shared a group
-- with can find you by name. On unless you turn it off (Profile → Privacy).
-- Until this runs, search finds only people you already share a group with.
alter table public.users add column if not exists findable_by_name boolean not null default true;
