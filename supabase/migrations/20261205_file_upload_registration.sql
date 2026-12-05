-- File metadata is inserted by the authenticated Edge Function, which validates
-- ownership before using service_role to bypass browser-side RLS.
grant all on table public.nexa_files to service_role;
grant usage, select on sequence public.nexa_files_id_seq to service_role;
