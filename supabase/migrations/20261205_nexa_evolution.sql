-- NEXA AI evolution data model
-- Additive migration only.

alter table public.nexa_conversations
  add column if not exists project_id bigint,
  add column if not exists temporary boolean not null default false,
  add column if not exists system_instruction text,
  add column if not exists mode text not null default 'chat',
  add column if not exists model text;
alter table public.nexa_conversations
  add column if not exists favorite boolean not null default false,
  add column if not exists archived boolean not null default false;





alter table public.nexa_messages
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create table if not exists public.nexa_projects (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '',
  instructions text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.nexa_projects
  add column if not exists archived boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'nexa_conversations_project_fk'
  ) then
    alter table public.nexa_conversations
      add constraint nexa_conversations_project_fk
      foreign key (project_id) references public.nexa_projects(id) on delete set null;
  end if;
end $$;

create table if not exists public.nexa_memory (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 4000),
  source text not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.nexa_prompt_library (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  prompt text not null check (char_length(prompt) between 1 and 16000),
  category text not null default 'general',
  created_at timestamptz not null default now()
);

create table if not exists public.nexa_files (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id bigint references public.nexa_conversations(id) on delete set null,
  storage_path text not null,
  name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  extracted_text text,
  analysis text,
  created_at timestamptz not null default now()
);

create table if not exists public.nexa_shares (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id bigint not null references public.nexa_conversations(id) on delete cascade,
  token text not null unique check (char_length(token) between 32 and 128),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.nexa_api_keys (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  key_hash text not null unique,
  key_prefix text not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.nexa_api_keys
  add column if not exists permissions text[] not null default array['chat'];

create table if not exists public.nexa_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  memory_enabled boolean not null default true,
  preferred_language text not null default 'auto',
  response_style text not null default 'balanced',
  updated_at timestamptz not null default now()
);

create table if not exists public.nexa_research_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id bigint references public.nexa_conversations(id) on delete cascade,
  query text not null,
  report text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.nexa_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists nexa_project_user_idx on public.nexa_projects (user_id, updated_at desc);
create index if not exists nexa_memory_user_idx on public.nexa_memory (user_id, updated_at desc);
create index if not exists nexa_prompt_user_idx on public.nexa_prompt_library (user_id, created_at desc);
create index if not exists nexa_file_user_idx on public.nexa_files (user_id, created_at desc);
create index if not exists nexa_share_token_idx on public.nexa_shares (token, expires_at);
create index if not exists nexa_api_key_user_idx on public.nexa_api_keys (user_id, created_at desc);

alter table public.nexa_projects enable row level security;
alter table public.nexa_memory enable row level security;
alter table public.nexa_prompt_library enable row level security;
alter table public.nexa_files enable row level security;
alter table public.nexa_shares enable row level security;
alter table public.nexa_api_keys enable row level security;
alter table public.nexa_preferences enable row level security;
alter table public.nexa_research_records enable row level security;
alter table public.nexa_audit_logs enable row level security;

revoke all on public.nexa_projects, public.nexa_memory, public.nexa_prompt_library,
  public.nexa_files, public.nexa_shares, public.nexa_api_keys,
  public.nexa_preferences, public.nexa_research_records, public.nexa_audit_logs
  from anon, authenticated;

grant select, insert, update, delete on public.nexa_projects, public.nexa_memory,
  public.nexa_prompt_library, public.nexa_files, public.nexa_shares
  to authenticated;
grant select (id,name,key_prefix,last_used_at,revoked_at,created_at) on public.nexa_api_keys to authenticated;
grant select, insert, update, delete on public.nexa_preferences, public.nexa_research_records to authenticated;

create policy nexa_projects_owner on public.nexa_projects for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexa_memory_owner on public.nexa_memory for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexa_prompts_owner on public.nexa_prompt_library for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexa_files_owner on public.nexa_files for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexa_shares_owner on public.nexa_shares for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexa_api_keys_owner on public.nexa_api_keys for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexa_preferences_owner on public.nexa_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy nexa_research_owner on public.nexa_research_records for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'nexa-files',
  'nexa-files',
  false,
  20971520,
  array['text/plain','text/markdown','text/csv','application/json','text/html',
        'application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'image/png','image/jpeg','image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "nexa-files-own-read" on storage.objects;
drop policy if exists "nexa-files-own-write" on storage.objects;
drop policy if exists "nexa-files-own-delete" on storage.objects;

create policy "nexa-files-own-read" on storage.objects for select to authenticated
  using (bucket_id = 'nexa-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "nexa-files-own-write" on storage.objects for insert to authenticated
  with check (bucket_id = 'nexa-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "nexa-files-own-delete" on storage.objects for delete to authenticated
  using (bucket_id = 'nexa-files' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.nexa_shared_conversation(p_token text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'conversation', json_build_object(
      'title', c.title,
      'created_at', c.created_at
    ),
    'messages', coalesce(
      (
        select json_agg(json_build_object('role', m.role, 'content', m.content, 'created_at', m.created_at) order by m.id)
        from public.nexa_messages m
        where m.conversation_id = c.id
      ),
      '[]'::json
    )
  )
  from public.nexa_shares s
  join public.nexa_conversations c on c.id = s.conversation_id
  where s.token = p_token
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

revoke all on function public.nexa_shared_conversation(text) from public, anon, authenticated;
grant execute on function public.nexa_shared_conversation(text) to anon, authenticated;
