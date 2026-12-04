-- NEXA AI schema. Tables are prefixed nexa_ so it is safe to run inside a shared project (ilogia-db).
-- STEP 1: put YOUR email below. Only this email becomes the owner (admin). Then run the whole file in the SQL Editor.

create table if not exists public.nexa_settings (
  id int primary key default 1 check (id = 1),
  owner_email text,
  allow_registration boolean not null default false,
  user_daily_limit int not null default 20,
  daily_request_limit int not null default 100
);
insert into public.nexa_settings (id, owner_email) values (1, 'you@example.com') on conflict (id) do nothing;

create table if not exists public.nexa_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now()
);
create table if not exists public.nexa_conversations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.nexa_messages (
  id bigint generated always as identity primary key,
  conversation_id bigint not null references public.nexa_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  model text,
  created_at timestamptz not null default now()
);
create table if not exists public.nexa_usage (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  provider text, model text, input_tokens int, output_tokens int,
  status text not null, error text,
  created_at timestamptz not null default now()
);
create index if not exists nexa_conv_user_idx on public.nexa_conversations (user_id, updated_at desc);
create index if not exists nexa_msg_conv_idx on public.nexa_messages (conversation_id, id);
create index if not exists nexa_usage_time_idx on public.nexa_usage (created_at);
create index if not exists nexa_usage_user_idx on public.nexa_usage (user_id, created_at);

alter table public.nexa_settings enable row level security;
alter table public.nexa_profiles enable row level security;
alter table public.nexa_conversations enable row level security;
alter table public.nexa_messages enable row level security;
alter table public.nexa_usage enable row level security;

revoke all on public.nexa_settings, public.nexa_profiles, public.nexa_conversations, public.nexa_messages, public.nexa_usage from anon, authenticated;
grant select on public.nexa_profiles to authenticated;
grant update (name) on public.nexa_profiles to authenticated;
grant select, delete on public.nexa_conversations to authenticated;
grant update (title) on public.nexa_conversations to authenticated;
grant select on public.nexa_messages to authenticated;
grant all on public.nexa_settings, public.nexa_profiles, public.nexa_conversations, public.nexa_messages, public.nexa_usage to service_role;

create policy nexa_profiles_select on public.nexa_profiles for select to authenticated using (id = (select auth.uid()));
create policy nexa_profiles_update on public.nexa_profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy nexa_conv_select on public.nexa_conversations for select to authenticated using (user_id = (select auth.uid()));
create policy nexa_conv_update on public.nexa_conversations for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexa_conv_delete on public.nexa_conversations for delete to authenticated using (user_id = (select auth.uid()));
create policy nexa_msg_select on public.nexa_messages for select to authenticated using (
  exists (select 1 from public.nexa_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())));

-- Public flag: is sign-up open?
create or replace function public.nexa_public_state() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('registration', coalesce((select allow_registration from public.nexa_settings where id = 1), false))
$$;

-- Creates the NEXA profile on first sign-in. The owner email always works; everyone else only while sign-up is open.
create or replace function public.nexa_ensure_profile(p_name text default '') returns public.nexa_profiles
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); p public.nexa_profiles; em text; nm text; s public.nexa_settings;
begin
  if uid is null then raise exception 'unauthenticated'; end if;
  select * into p from public.nexa_profiles where id = uid;
  if found then return p; end if;
  perform pg_advisory_xact_lock(7331);
  select email into em from auth.users where id = uid;
  select * into s from public.nexa_settings where id = 1;
  nm := left(coalesce(nullif(trim(p_name), ''), split_part(em, '@', 1), 'User'), 100);
  if s.owner_email is not null and lower(s.owner_email) = lower(em) then
    insert into public.nexa_profiles (id, name, role) values (uid, nm, 'owner') returning * into p;
  elsif s.allow_registration then
    insert into public.nexa_profiles (id, name, role) values (uid, nm, 'member') returning * into p;
  else
    raise exception 'registration_closed';
  end if;
  return p;
end $$;

create or replace function public.nexa_stats() returns json
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); pr public.nexa_profiles; s public.nexa_settings;
  d timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc'; j jsonb;
begin
  select * into pr from public.nexa_profiles where id = uid;
  if not found then raise exception 'unauthenticated'; end if;
  select * into s from public.nexa_settings where id = 1;
  j := jsonb_build_object(
    'conversations', (select count(*) from public.nexa_conversations where user_id = uid),
    'messages', (select count(*) from public.nexa_messages m join public.nexa_conversations c on c.id = m.conversation_id where c.user_id = uid),
    'requests_today', (select count(*) from public.nexa_usage where user_id = uid and created_at >= d),
    'errors_today', (select count(*) from public.nexa_usage where user_id = uid and status = 'error' and created_at >= d),
    'tokens_month', (select coalesce(sum(coalesce(input_tokens,0) + coalesce(output_tokens,0)), 0) from public.nexa_usage where user_id = uid and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'),
    'user_daily_limit', s.user_daily_limit, 'daily_request_limit', s.daily_request_limit);
  if pr.role = 'owner' then
    j := j || jsonb_build_object('allow_registration', s.allow_registration,
      'members', (select count(*) from public.nexa_profiles where role <> 'owner'));
  end if;
  return j::json;
end $$;

create or replace function public.nexa_save_settings(p_allow boolean, p_user int, p_site int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.nexa_profiles where id = auth.uid() and role = 'owner') then raise exception 'forbidden'; end if;
  update public.nexa_settings set allow_registration = coalesce(p_allow, false),
    user_daily_limit = greatest(1, least(1000, coalesce(p_user, 20))),
    daily_request_limit = greatest(1, least(100000, coalesce(p_site, 100))) where id = 1;
end $$;

-- Deletes only the member's NEXA data. It never touches auth.users, so other apps on the project keep the account.
create or replace function public.nexa_delete_account() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if exists (select 1 from public.nexa_profiles where id = uid and role = 'owner') then raise exception 'forbidden'; end if;
  delete from public.nexa_conversations where user_id = uid;
  update public.nexa_usage set user_id = null, error = null where user_id = uid;
  delete from public.nexa_profiles where id = uid;
end $$;

revoke execute on function public.nexa_public_state(), public.nexa_ensure_profile(text), public.nexa_stats(),
  public.nexa_save_settings(boolean,int,int), public.nexa_delete_account() from public, anon, authenticated;
grant execute on function public.nexa_public_state() to anon, authenticated;
grant execute on function public.nexa_ensure_profile(text), public.nexa_stats(), public.nexa_save_settings(boolean,int,int), public.nexa_delete_account() to authenticated;
