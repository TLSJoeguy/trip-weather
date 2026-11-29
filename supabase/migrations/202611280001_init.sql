-- User-owned trip inputs. Provider routes and weather results are not stored.
create table if not exists public.saved_trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  origin text not null check (char_length(origin) <= 200),
  destination text not null check (char_length(destination) <= 200),
  departure_time timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.saved_trips enable row level security;
revoke all on public.saved_trips from anon;
grant select, insert, delete on public.saved_trips to authenticated;

drop policy if exists "Users can read their own saved trips" on public.saved_trips;
create policy "Users can read their own saved trips"
  on public.saved_trips for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users can save their own trips" on public.saved_trips;
create policy "Users can save their own trips"
  on public.saved_trips for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Users can delete their own trips" on public.saved_trips;
create policy "Users can delete their own trips"
  on public.saved_trips for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- Per-minute server-side quota. IP addresses are HMAC-hashed before insertion;
-- the raw address is never stored. Only the server's service-role client can call it.
create table if not exists public.trip_compare_quotas (
  subject_hash text not null,
  window_started_at timestamptz not null,
  request_count integer not null default 0,
  primary key (subject_hash, window_started_at)
);
alter table public.trip_compare_quotas enable row level security;
revoke all on public.trip_compare_quotas from anon, authenticated;
grant all on public.trip_compare_quotas to service_role;

create or replace function public.consume_trip_compare_quota(subject_hash text, request_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  p_subject_hash alias for $1;
  p_request_limit alias for $2;
  next_count integer;
  this_minute timestamptz := date_trunc('minute', now());
begin
  insert into public.trip_compare_quotas (subject_hash, window_started_at, request_count)
  values (p_subject_hash, this_minute, 1)
  on conflict (subject_hash, window_started_at)
  do update set request_count = public.trip_compare_quotas.request_count + 1
  returning request_count into next_count;

  return next_count <= p_request_limit;
end;
$$;
revoke all on function public.consume_trip_compare_quota(text, integer) from public, anon, authenticated;
grant execute on function public.consume_trip_compare_quota(text, integer) to service_role;
