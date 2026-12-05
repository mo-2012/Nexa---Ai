-- NEXA AI security foundation
-- Safe, additive migration. It does not delete users or existing data.

alter table public.nexa_usage
  add column if not exists completed_at timestamptz;

create index if not exists nexa_usage_reserved_idx
  on public.nexa_usage (status, created_at);

-- Atomically reserves a chat request for both user and site limits.
-- This function is intentionally usable only by the service_role.
create or replace function public.nexa_reserve_usage(
  p_user_id uuid,
  p_user_daily_limit int,
  p_daily_request_limit int,
  p_minute_limit int default 10
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  pr public.nexa_profiles;
  s public.nexa_settings;
  day_start timestamptz := date_trunc('day', now());
  minute_start timestamptz := now() - interval '1 minute';
  user_count bigint;
  minute_count bigint;
  site_count bigint;
  reservation_id bigint;
begin
  if p_user_id is null then
    raise exception 'unauthenticated';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select * into pr from public.nexa_profiles where id = p_user_id;
  if not found then
    raise exception 'unauthenticated';
  end if;
  select * into s from public.nexa_settings where id = 1;

  select count(*) into minute_count
  from public.nexa_usage
  where user_id = p_user_id
    and created_at >= minute_start;

  if minute_count >= greatest(1, least(p_minute_limit, 100)) then
    raise exception 'rate_limited';
  end if;

  select count(*) into user_count
  from public.nexa_usage
  where user_id = p_user_id
    and created_at >= day_start;

  if pr.role <> 'owner'
     and user_count >= greatest(1, least(coalesce(s.user_daily_limit, p_user_daily_limit), 1000)) then
    raise exception 'user_limit';
  end if;

  select count(*) into site_count
  from public.nexa_usage
  where created_at >= day_start;

  if site_count >= greatest(1, least(coalesce(s.daily_request_limit, p_daily_request_limit), 100000)) then
    raise exception 'user_limit';
  end if;

  insert into public.nexa_usage (user_id, status)
  values (p_user_id, 'reserved')
  returning id into reservation_id;

  return reservation_id;
end;
$$;

create or replace function public.nexa_complete_usage(
  p_reservation_id bigint,
  p_user_id uuid,
  p_provider text,
  p_model text,
  p_status text,
  p_input_tokens int default null,
  p_output_tokens int default null,
  p_error text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status not in ('ok', 'error') then
    raise exception 'invalid_status';
  end if;

  update public.nexa_usage
  set provider = left(coalesce(p_provider, ''), 255),
      model = left(coalesce(p_model, ''), 255),
      status = p_status,
      input_tokens = greatest(0, least(coalesce(p_input_tokens, 0), 1000000)),
      output_tokens = greatest(0, least(coalesce(p_output_tokens, 0), 1000000)),
      error = case when p_status = 'error' then left(coalesce(p_error, ''), 1000) else null end,
      completed_at = now()
  where id = p_reservation_id
    and user_id = p_user_id
    and status = 'reserved';

  if not found then
    raise exception 'reservation_not_found';
  end if;
end;
$$;

-- Deletes only application data for a known non-owner account.
-- Auth deletion is performed by the Edge Function using the Supabase Admin API.
create or replace function public.nexa_delete_account_by_id(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then
    raise exception 'unauthenticated';
  end if;
  if exists (
    select 1 from public.nexa_profiles
    where id = p_user_id and role = 'owner'
  ) then
    raise exception 'forbidden';
  end if;

  delete from public.nexa_conversations where user_id = p_user_id;
  update public.nexa_usage
  set user_id = null, error = null
  where user_id = p_user_id;
  delete from public.nexa_profiles where id = p_user_id;
end;
$$;

revoke execute on function public.nexa_reserve_usage(uuid,int,int,int),
  public.nexa_complete_usage(bigint,uuid,text,text,text,int,int,text),
  public.nexa_delete_account_by_id(uuid)
  from public, anon, authenticated;
grant execute on function public.nexa_reserve_usage(uuid,int,int,int),
  public.nexa_complete_usage(bigint,uuid,text,text,text,int,int,text),
  public.nexa_delete_account_by_id(uuid)
  to service_role;
