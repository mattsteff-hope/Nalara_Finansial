-- The ERP and POS apps connect to Postgres directly through Drizzle as the
-- `postgres` role and never use Supabase's auto-generated Data API
-- (PostgREST/pg_graphql). Because that role has BYPASSRLS, enabling RLS here
-- does not affect the application, while it closes anon/authenticated access
-- to the schema. Every table is owned by `postgres`.
--
-- This closes the "Sensitive data publicly accessible"
-- (sensitive_columns_exposed) and "RLS Disabled in Public"
-- (rls_disabled_in_public) Supabase Security Advisor findings for the tables
-- that held password hashes, session tokens, invite tokens and OAuth tokens.
do $$
declare
  tbl record;
begin
  for tbl in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
  loop
    execute format('alter table public.%I enable row level security', tbl.relname);
  end loop;
end
$$;
--> statement-breakpoint
revoke all on all tables in schema public from anon, authenticated;
--> statement-breakpoint
revoke all on all sequences in schema public from anon, authenticated;
--> statement-breakpoint
alter default privileges in schema public revoke all on tables from anon, authenticated;
--> statement-breakpoint
alter default privileges in schema public revoke all on sequences from anon, authenticated;
