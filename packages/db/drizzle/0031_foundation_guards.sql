-- Workstream A foundation guards.
-- A1: database-enforced double-entry journal balance.
-- A2: database audit capture (the schema objects above are generated from
-- schema.ts; this file appends the RLS/trigger/view layer below).
-- Schema baseline: 0030_friendly_dark_phoenix.
-- Migration tag: 0031_foundation_guards.
CREATE TABLE "audit_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"txid" bigint DEFAULT txid_current() NOT NULL,
	"table_name" text NOT NULL,
	"operation" text NOT NULL,
	"row_id" text NOT NULL,
	"company_id" integer,
	"old_row" jsonb,
	"new_row" jsonb,
	"db_role" text NOT NULL,
	CONSTRAINT "audit_events_operation_check" CHECK ("audit_events"."operation" IN ('INSERT','UPDATE','DELETE'))
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "txid" bigint DEFAULT txid_current();--> statement-breakpoint
CREATE INDEX "idx_audit_events_company_occurred" ON "audit_events" USING btree ("company_id","occurred_at");--> statement-breakpoint
CREATE INDEX "idx_audit_events_table_row" ON "audit_events" USING btree ("table_name","row_id","occurred_at");--> statement-breakpoint
CREATE INDEX "idx_audit_events_txid" ON "audit_events" USING btree ("txid");--> statement-breakpoint
CREATE INDEX "idx_audit_log_txid" ON "audit_log" USING btree ("txid");
--> statement-breakpoint
-- Workstream A1: database-enforced double-entry invariant.
--
-- The application already validates balance in postJournalEntry(), but that
-- protects only write paths that call the application code. This guard makes
-- the invariant part of the database itself: a journal entry can only be
-- committed when it has at least two lines and total debits equal total
-- credits. Constraint triggers are initially deferred so the header and all
-- lines can be inserted in one transaction, with the check running at commit.

create or replace function public.assert_journal_entry_balanced(p_entry_id integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_header_exists boolean;
  v_line_count bigint;
  v_debit_total numeric;
  v_credit_total numeric;
begin
  select exists (
    select 1
    from public.journal_entries
    where id = p_entry_id
  ) into v_header_exists;

  -- A header can disappear through a cascade (for example, tenant cleanup).
  -- There is no ledger entry left to validate in that case. Normal app paths
  -- never delete a posted entry; they void it and post a reversal.
  if not v_header_exists then
    return;
  end if;

  select
    count(*),
    coalesce(sum(debit_cents), 0),
    coalesce(sum(credit_cents), 0)
  into v_line_count, v_debit_total, v_credit_total
  from public.journal_entry_lines
  where journal_entry_id = p_entry_id;

  if v_line_count < 2 then
    raise exception using
      errcode = '23514',
      message = format('Journal entry %s must have at least two lines', p_entry_id),
      detail = format('Found %s line(s).', v_line_count),
      schema = 'public',
      table = 'journal_entry_lines';
  end if;

  if v_debit_total <> v_credit_total then
    raise exception using
      errcode = '23514',
      message = format('Journal entry %s is unbalanced', p_entry_id),
      detail = format('Debits: %s cents; credits: %s cents.', v_debit_total, v_credit_total),
      schema = 'public',
      table = 'journal_entry_lines';
  end if;
end;
$$;
--> statement-breakpoint

create or replace function public.guard_journal_entry_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'journal_entries' then
    -- Only an INSERT can introduce a new entry. Header updates (for example,
    -- changing Posted to Voided) cannot alter the line totals, and a header
    -- DELETE cascades to line deletes, which are handled by the line guards.
    if tg_op = 'INSERT' then
      perform public.assert_journal_entry_balanced(new.id);
    end if;
    return null;
  end if;

  if tg_op = 'DELETE' then
    perform public.assert_journal_entry_balanced(old.journal_entry_id);
  elsif tg_op = 'UPDATE' then
    perform public.assert_journal_entry_balanced(old.journal_entry_id);
    if new.journal_entry_id is distinct from old.journal_entry_id then
      perform public.assert_journal_entry_balanced(new.journal_entry_id);
    end if;
  else
    perform public.assert_journal_entry_balanced(new.journal_entry_id);
  end if;

  return null;
end;
$$;
--> statement-breakpoint

drop trigger if exists journal_entries_balance_guard on public.journal_entries;
create constraint trigger journal_entries_balance_guard
after insert on public.journal_entries
deferrable initially deferred
for each row execute function public.guard_journal_entry_balance();
--> statement-breakpoint

drop trigger if exists journal_entry_lines_balance_insert on public.journal_entry_lines;
create constraint trigger journal_entry_lines_balance_insert
after insert on public.journal_entry_lines
deferrable initially deferred
for each row execute function public.guard_journal_entry_balance();
--> statement-breakpoint

drop trigger if exists journal_entry_lines_balance_update on public.journal_entry_lines;
create constraint trigger journal_entry_lines_balance_update
after update of journal_entry_id, debit_cents, credit_cents on public.journal_entry_lines
deferrable initially deferred
for each row execute function public.guard_journal_entry_balance();
--> statement-breakpoint

drop trigger if exists journal_entry_lines_balance_delete on public.journal_entry_lines;
create constraint trigger journal_entry_lines_balance_delete
after delete on public.journal_entry_lines
deferrable initially deferred
for each row execute function public.guard_journal_entry_balance();
revoke execute on function public.assert_journal_entry_balanced(integer) from public, anon, authenticated;
revoke execute on function public.guard_journal_entry_balance() from public, anon, authenticated;
--> statement-breakpoint
alter table public.audit_events enable row level security;
revoke all on table public.audit_events from anon, authenticated;
revoke all on sequence public.audit_events_id_seq from anon, authenticated;
--> statement-breakpoint

-- 3. Remove credential-like keys from row snapshots. This is deliberately
--    name-based so future secret columns are not accidentally written to the
--    audit trail.
create or replace function public.redact_audit_row(p_row jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_object_agg(key, value order by key),
    '{}'::jsonb
  )
  from jsonb_each(p_row)
  where key !~* '(^|_)(password|passwd|pin|secret|token|api_?key|private_?key|access_?key|client_?secret|webhook_?secret|authorization|credential)(_|$)'
$$;
--> statement-breakpoint

-- 4. Generic after-row audit trigger. Optional args are parent_table, fk_column,
--    used for child rows that do not carry company_id themselves.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_company_id integer;
  v_row_id text;
  v_parent_id text;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    v_old := public.redact_audit_row(to_jsonb(old));
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_new := public.redact_audit_row(to_jsonb(new));
  end if;

  v_row_id := coalesce(v_new->>'id', v_old->>'id');
  v_company_id := coalesce(
    nullif(v_new->>'company_id', '')::integer,
    nullif(v_old->>'company_id', '')::integer
  );

  if v_company_id is null and tg_nargs >= 2 then
    v_parent_id := coalesce(v_new->>tg_argv[1], v_old->>tg_argv[1]);
    if v_parent_id is not null then
      execute format('select company_id from public.%I where id = $1', tg_argv[0])
        into v_company_id
        using v_parent_id::integer;
    end if;
  end if;

  insert into public.audit_events
    (table_name, operation, row_id, company_id, old_row, new_row, db_role)
  values
    (tg_table_name, tg_op, v_row_id, v_company_id, v_old, v_new, session_user);

  return null;
end;
$$;
--> statement-breakpoint

-- 5. Append-only protection for both audit tables.
create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = format('%s is append-only and cannot be modified or deleted', tg_table_name);
end;
$$;
--> statement-breakpoint

drop trigger if exists audit_events_append_only on public.audit_events;
create trigger audit_events_append_only
before update or delete on public.audit_events
for each row execute function public.prevent_audit_mutation();
--> statement-breakpoint

drop trigger if exists audit_events_no_truncate on public.audit_events;
create trigger audit_events_no_truncate
before truncate on public.audit_events
for each statement execute function public.prevent_audit_mutation();
--> statement-breakpoint

drop trigger if exists audit_log_append_only on public.audit_log;
create trigger audit_log_append_only
before update or delete on public.audit_log
for each row execute function public.prevent_audit_mutation();
--> statement-breakpoint

drop trigger if exists audit_log_no_truncate on public.audit_log;
create trigger audit_log_no_truncate
before truncate on public.audit_log
for each statement execute function public.prevent_audit_mutation();
--> statement-breakpoint

-- 6. Give the application a read-side way to resolve the acting user for a
--    database event: every row written by the app's audit logger in the same
--    transaction shares the txid.
create or replace view public.audit_events_resolved
with (security_invoker = true) as
select
  e.id,
  e.occurred_at,
  e.txid,
  e.table_name,
  e.operation,
  e.row_id,
  e.company_id,
  e.old_row,
  e.new_row,
  e.db_role,
  a.actor_name,
  a.app_actions
from public.audit_events e
left join lateral (
  select
    string_agg(distinct al.user_name, ', ' order by al.user_name) as actor_name,
    array_agg(distinct al.action order by al.action) as app_actions
  from public.audit_log al
  where al.txid = e.txid
) a on true;
--> statement-breakpoint

revoke all on table public.audit_events_resolved from anon, authenticated;
revoke all on sequence public.audit_events_id_seq from anon, authenticated;
--> statement-breakpoint

-- 7. Attach the trigger manifest. Direct tables carry company_id; child tables
--    use (parent_table, fk_column) to resolve it.
do $$
declare
  rec record;
begin
  for rec in
    select *
    from (values
      ('journal_entries', null::text, null::text),
      ('journal_entry_lines', 'journal_entries', 'journal_entry_id'),
      ('invoices', null::text, null::text),
      ('invoice_lines', 'invoices', 'invoice_id'),
      ('invoice_payments', 'invoices', 'invoice_id'),
      ('bills', null::text, null::text),
      ('bill_lines', 'bills', 'bill_id'),
      ('bill_payments', 'bills', 'bill_id'),
      ('credit_notes', null::text, null::text),
      ('credit_note_lines', 'credit_notes', 'credit_note_id'),
      ('credit_note_applications', 'credit_notes', 'credit_note_id'),
      ('credit_note_refunds', 'credit_notes', 'credit_note_id'),
      ('purchase_orders', null::text, null::text),
      ('purchase_order_lines', 'purchase_orders', 'purchase_order_id'),
      ('expense_claims', null::text, null::text),
      ('expense_claim_lines', 'expense_claims', 'expense_claim_id'),
      ('expense_claim_reimbursements', 'expense_claims', 'expense_claim_id'),
      ('payment_requests', null::text, null::text),
      ('marketplace_settlements', null::text, null::text),
      ('delivery_settlements', null::text, null::text),
      ('bank_feed_transactions', null::text, null::text),
      ('bank_reconciliations', null::text, null::text),
      ('pay_runs', null::text, null::text),
      ('payslips', 'pay_runs', 'pay_run_id'),
      ('pay_run_payments', 'pay_runs', 'pay_run_id'),
      ('efaktur_documents', null::text, null::text),
      ('company_tax_settings', null::text, null::text),
      ('pph_final_umkm_records', null::text, null::text),
      ('pph_final_umkm_payments', 'pph_final_umkm_records', 'record_id'),
      ('fixed_assets', null::text, null::text),
      ('depreciation_entries', 'fixed_assets', 'asset_id'),
      ('inventory_movements', null::text, null::text),
      ('inventory_stock', 'inventory_items', 'item_id'),
      ('pos_orders', null::text, null::text),
      ('pos_order_lines', 'pos_orders', 'order_id'),
      ('pos_shifts', null::text, null::text),
      ('pos_day_closes', null::text, null::text),
      ('payment_provider_configs', null::text, null::text),
      ('bank_feed_provider_configs', null::text, null::text),
      ('marketplace_connector_configs', null::text, null::text),
      ('delivery_provider_configs', null::text, null::text),
      ('users', null::text, null::text),
      ('invites', null::text, null::text),
      ('employees', null::text, null::text),
      ('chart_of_accounts', null::text, null::text),
      ('exchange_rates', null::text, null::text),
      ('emergency_budget_requests', null::text, null::text),
      ('company_budget_lines', null::text, null::text),
      ('company_wide_summary', null::text, null::text)
    ) as m(table_name, parent_table, fk_column)
  loop
    execute format(
      'drop trigger if exists %I on public.%I',
      'audit_row_' || rec.table_name,
      rec.table_name
    );

    if rec.parent_table is null then
      execute format(
        'create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row_change()',
        'audit_row_' || rec.table_name,
        rec.table_name
      );
    else
      execute format(
        'create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row_change(%L, %L)',
        'audit_row_' || rec.table_name,
        rec.table_name,
        rec.parent_table,
        rec.fk_column
      );
    end if;
  end loop;
end;
$$;
--> statement-breakpoint

revoke execute on function public.audit_row_change() from public, anon, authenticated;
revoke execute on function public.prevent_audit_mutation() from public, anon, authenticated;
revoke execute on function public.redact_audit_row(jsonb) from public, anon, authenticated;

comment on table public.audit_events is 'Append-only database-level audit trail for financial and access-control writes.';
comment on column public.audit_log.txid is 'PostgreSQL transaction id; links application audit rows to public.audit_events. NULL for rows written before this column existed.';
