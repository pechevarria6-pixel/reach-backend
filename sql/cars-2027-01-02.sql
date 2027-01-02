-- ─── Rental cars Reach books itself (Duffel Cars) ───────────────────────
-- REACH-KAYAK-AND-EXPEDIA-BUILD.md, Part C. Run by the owner in the Supabase
-- SQL editor — as a dry run first:
--
--   begin;  <paste everything below>  rollback;
--
-- then again with commit. Safe to re-run. Nothing existing changes.
--
-- Until this runs, POST /api/cars/book refuses before it asks Duffel
-- anything: a car booked with nowhere to record it is a booking nobody on
-- the trip can see or cancel.

-- 1. A booking may be a car. The original check (sql/bookings.sql) names
--    flight, hotel, activity, event and restaurant; Postgres named it
--    bookings_vertical_check. Replaced, not widened in place, because a
--    check constraint cannot be altered.
alter table public.bookings drop constraint if exists bookings_vertical_check;
alter table public.bookings add constraint bookings_vertical_check
  check (vertical in ('flight', 'hotel', 'activity', 'event', 'restaurant', 'car'));

-- 2. One booking per quote, however many taps. A double tap is two requests
--    at once; a check in code reads "nothing there" twice. The row is written
--    before Duffel is asked, so the second tap is refused by this index and
--    never reaches Duffel.
create unique index if not exists bookings_car_quote_once
  on public.bookings ((request_payload->>'quote_id'))
  where vertical = 'car';

-- 3. Where the driver lives. A rental company prices and insures by country
--    of residence, and Reach has never stored it. Two-letter ISO code, or
--    null for "not answered yet" — asked once, the first time it is needed.
alter table public.users add column if not exists residence_country_code text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'users_residence_country_code_shape') then
    alter table public.users add constraint users_residence_country_code_shape
      check (residence_country_code is null or residence_country_code ~ '^[A-Z]{2}$');
  end if;
end $$;
