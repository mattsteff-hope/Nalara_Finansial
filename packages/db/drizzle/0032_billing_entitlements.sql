CREATE TABLE "company_entitlement_overrides" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"feature_key" text NOT NULL,
	"enabled" boolean NOT NULL,
	"reason" text NOT NULL,
	"expires_at" timestamp with time zone,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_entitlement_overrides_feature_key_check" CHECK ("company_entitlement_overrides"."feature_key" IN ('payroll','budgets','projects','integrations','ai'))
);
--> statement-breakpoint
CREATE TABLE "company_subscriptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"plan_code" text NOT NULL,
	"status" text NOT NULL,
	"trial_started_at" timestamp with time zone,
	"trial_ends_at" timestamp with time zone,
	"current_period_start" timestamp with time zone,
	"current_period_end" timestamp with time zone,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_subscriptions_plan_code_check" CHECK ("company_subscriptions"."plan_code" IN ('starter','growth','legacy')),
	CONSTRAINT "company_subscriptions_status_check" CHECK ("company_subscriptions"."status" IN ('trialing','active','past_due','cancelled'))
);
--> statement-breakpoint
ALTER TABLE "company_entitlement_overrides" ADD CONSTRAINT "company_entitlement_overrides_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_entitlement_overrides" ADD CONSTRAINT "company_entitlement_overrides_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_subscriptions" ADD CONSTRAINT "company_subscriptions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_company_entitlement_overrides_company_feature" ON "company_entitlement_overrides" USING btree ("company_id","feature_key");--> statement-breakpoint
CREATE INDEX "idx_company_entitlement_overrides_company" ON "company_entitlement_overrides" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_company_subscriptions_company" ON "company_subscriptions" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_company_subscriptions_plan" ON "company_subscriptions" USING btree ("plan_code");--> statement-breakpoint
CREATE INDEX "idx_company_subscriptions_status" ON "company_subscriptions" USING btree ("status");
--> statement-breakpoint

-- Workstream B2 - commercial subscriptions and entitlements.
-- Plan definitions (Starter/Growth/Legacy) live in app code so changing a
-- price or feature bundle is a reviewed deployment, not a database edit.
-- Existing companies are grandfathered into the internal legacy plan; any
-- company created after this migration starts a 14-day Growth trial.

-- 1. Grandfather pre-existing tenants without interrupting current use.
insert into public.company_subscriptions (company_id, plan_code, status, created_at, updated_at)
select c.id, 'legacy', 'active', now(), now()
from public.companies c
on conflict (company_id) do nothing;
--> statement-breakpoint

-- 2. Every future company gets a no-card trial automatically, regardless of
--    whether it was created from the ERP or POS signup path.
create or replace function public.create_company_trial_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.company_subscriptions
    (company_id, plan_code, status, trial_started_at, trial_ends_at)
  values
    (new.id, 'growth', 'trialing', now(), now() + interval '14 days')
  on conflict (company_id) do nothing;
  return new;
end;
$$;
--> statement-breakpoint

drop trigger if exists create_company_trial_subscription on public.companies;
create trigger create_company_trial_subscription
after insert on public.companies
for each row execute function public.create_company_trial_subscription();
--> statement-breakpoint

revoke execute on function public.create_company_trial_subscription() from public, anon, authenticated;
--> statement-breakpoint

-- 3. The app connects as the table owner; keep the new objects away from the
--    Supabase Data API roles and satisfy the RLS hardening gate.
alter table public.company_subscriptions enable row level security;
alter table public.company_entitlement_overrides enable row level security;
--> statement-breakpoint

revoke all on table public.company_subscriptions from anon, authenticated;
revoke all on table public.company_entitlement_overrides from anon, authenticated;
revoke all on sequence public.company_subscriptions_id_seq from anon, authenticated;
revoke all on sequence public.company_entitlement_overrides_id_seq from anon, authenticated;
--> statement-breakpoint

-- 4. Subscription and override changes carry company context and append-only
--    audit history. Override actors are resolved through audit_log.txid when
--    the admin write path logs its application audit event.
drop trigger if exists audit_row_company_subscriptions on public.company_subscriptions;
create trigger audit_row_company_subscriptions
after insert or update or delete on public.company_subscriptions
for each row execute function public.audit_row_change();
--> statement-breakpoint

drop trigger if exists audit_row_company_entitlement_overrides on public.company_entitlement_overrides;
create trigger audit_row_company_entitlement_overrides
after insert or update or delete on public.company_entitlement_overrides
for each row execute function public.audit_row_change();
--> statement-breakpoint

comment on table public.company_subscriptions is 'One billing/subscription state row per company; plan catalogue lives in application code.';
comment on table public.company_entitlement_overrides is 'Audited per-company feature grants/revocations for support and commercial exceptions.';
comment on function public.create_company_trial_subscription() is 'Assigns a no-card 14-day Growth trial whenever a new company is created.';