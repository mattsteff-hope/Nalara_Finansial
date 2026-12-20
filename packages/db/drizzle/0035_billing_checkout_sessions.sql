CREATE TABLE "billing_checkout_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"plan_code" text NOT NULL,
	"provider" text NOT NULL,
	"reference" text NOT NULL,
	"provider_session_id" text,
	"checkout_url" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"amount_cents" bigint NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"created_by_user_id" text,
	"expires_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_checkout_sessions_plan_code_check" CHECK ("billing_checkout_sessions"."plan_code" IN ('starter','growth')),
	CONSTRAINT "billing_checkout_sessions_status_check" CHECK ("billing_checkout_sessions"."status" IN ('pending','open','completed','cancelled','expired','failed')),
	CONSTRAINT "billing_checkout_sessions_amount_check" CHECK ("billing_checkout_sessions"."amount_cents" > 0),
	CONSTRAINT "billing_checkout_sessions_currency_check" CHECK ("billing_checkout_sessions"."currency" = 'IDR')
);
--> statement-breakpoint
ALTER TABLE "billing_checkout_sessions" ADD CONSTRAINT "billing_checkout_sessions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_checkout_sessions" ADD CONSTRAINT "billing_checkout_sessions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_billing_checkout_sessions_reference" ON "billing_checkout_sessions" USING btree ("reference");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_billing_checkout_sessions_provider_session" ON "billing_checkout_sessions" USING btree ("provider","provider_session_id");--> statement-breakpoint
CREATE INDEX "idx_billing_checkout_sessions_company_status" ON "billing_checkout_sessions" USING btree ("company_id","status");
--> statement-breakpoint

-- Workstream B3/B4 — provider-neutral hosted checkout attempts.
-- The adapter creates the provider session and returns its ID/URL; verified
-- webhook events remain the only path that changes subscription entitlement.

alter table public.billing_checkout_sessions enable row level security;
--> statement-breakpoint

revoke all on table public.billing_checkout_sessions from anon, authenticated;
revoke all on sequence public.billing_checkout_sessions_id_seq from anon, authenticated;
--> statement-breakpoint

drop trigger if exists audit_row_billing_checkout_sessions on public.billing_checkout_sessions;
create trigger audit_row_billing_checkout_sessions
after insert or update or delete on public.billing_checkout_sessions
for each row execute function public.audit_row_change();
--> statement-breakpoint

comment on table public.billing_checkout_sessions is 'Provider-neutral hosted checkout attempts: one row per intent, adapter session ID/URL and lifecycle status.';
comment on column public.billing_checkout_sessions.reference is 'Server-issued unique checkout reference passed to the provider; maps provider callbacks back to this attempt.';
comment on column public.billing_checkout_sessions.amount_cents is 'Checkout amount in the app rupiah-cents convention; only public plan prices may be used.';
