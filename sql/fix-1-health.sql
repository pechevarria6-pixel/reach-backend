-- ─── Health alert state (REACH-PRODUCT-FIXES-BUILD.md, Phase 1) ──────────
-- One row: the last status /api/health/deep saw and when it last emailed,
-- so the owner hears once when things get worse, every 6 hours while they
-- stay bad, and once on recovery — not on every scheduled run.
--
-- Run in the Supabase SQL editor, as a dry run first:
--   begin;  <everything below>  rollback;
-- then again with commit. Safe to re-run.
--
-- Until this runs, /api/health/deep still checks and answers, logs one line
-- saying the table is missing, and sends no email; the scheduled GitHub run
-- still fails on anything but "ok", so GitHub's own notice still reaches you.

create table if not exists public.health_state (
  id int primary key default 1 check (id = 1),
  status text not null default 'ok' check (status in ('ok', 'degraded', 'down')),
  last_alert_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Only the server's service role reads or writes it.
alter table public.health_state enable row level security;

insert into public.health_state (id) values (1) on conflict (id) do nothing;
