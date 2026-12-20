CREATE TABLE "billing_webhook_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"provider" text NOT NULL,
	"provider_event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"provider_subscription_id" text,
	"provider_checkout_session_id" text,
	"plan_code" text,
	"period_start" timestamp with time zone,
	"period_end" timestamp with time zone,
	"payload_hash" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "billing_webhook_events_plan_code_check" CHECK ("billing_webhook_events"."plan_code" IS NULL OR "billing_webhook_events"."plan_code" IN ('starter','growth','legacy'))
);
--> statement-breakpoint
ALTER TABLE "company_subscriptions" ADD COLUMN "billing_provider" text;--> statement-breakpoint
ALTER TABLE "company_subscriptions" ADD COLUMN "billing_provider_subscription_id" text;--> statement-breakpoint
ALTER TABLE "billing_webhook_events" ADD CONSTRAINT "billing_webhook_events_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_billing_webhook_events_provider_event" ON "billing_webhook_events" USING btree ("provider","provider_event_id");--> statement-breakpoint
CREATE INDEX "idx_billing_webhook_events_company" ON "billing_webhook_events" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_billing_webhook_events_received" ON "billing_webhook_events" USING btree ("received_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_company_subscriptions_billing_provider_subscription" ON "company_subscriptions" USING btree ("billing_provider","billing_provider_subscription_id");
--> statement-breakpoint

-- Workstream B3 — provider-agnostic billing event ledger.
-- The provider adapter is responsible for verifying the webhook signature
-- before the application calls the ingestion service. This migration only
-- stores idempotency metadata and links subscriptions to provider objects; it
-- does not couple the schema to a particular payment provider.

alter table public.billing_webhook_events enable row level security;
--> statement-breakpoint

revoke all on table public.billing_webhook_events from anon, authenticated;
revoke all on sequence public.billing_webhook_events_id_seq from anon, authenticated;
--> statement-breakpoint

drop trigger if exists audit_row_billing_webhook_events on public.billing_webhook_events;
create trigger audit_row_billing_webhook_events
after insert or update or delete on public.billing_webhook_events
for each row execute function public.audit_row_change();
--> statement-breakpoint

comment on table public.billing_webhook_events is 'Provider-agnostic idempotency ledger for verified billing webhook events; stores canonical metadata and a payload hash, not raw provider payloads.';
comment on column public.company_subscriptions.billing_provider is 'Payment provider name for the current paid subscription (null for trial/legacy/free).';
comment on column public.company_subscriptions.billing_provider_subscription_id is 'Provider-side subscription identifier; unique together with billing_provider.';
comment on column public.billing_webhook_events.payload_hash is 'SHA-256 hex digest of the raw webhook body; raw provider payloads are intentionally not stored.';
