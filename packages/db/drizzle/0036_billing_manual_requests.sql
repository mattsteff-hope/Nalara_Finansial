CREATE TABLE "billing_manual_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"plan_code" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_by_user_id" text,
	"payment_reference" text,
	"decision_note" text,
	"decided_by_user_id" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_manual_requests_plan_code_check" CHECK ("billing_manual_requests"."plan_code" IN ('starter','growth')),
	CONSTRAINT "billing_manual_requests_status_check" CHECK ("billing_manual_requests"."status" IN ('pending','approved','rejected','withdrawn')),
	CONSTRAINT "billing_manual_requests_amount_check" CHECK ("billing_manual_requests"."amount_cents" > 0),
	CONSTRAINT "billing_manual_requests_currency_check" CHECK ("billing_manual_requests"."currency" = 'IDR')
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "billing_reviewer" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_manual_requests" ADD CONSTRAINT "billing_manual_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_manual_requests" ADD CONSTRAINT "billing_manual_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_manual_requests" ADD CONSTRAINT "billing_manual_requests_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_billing_manual_requests_company_status" ON "billing_manual_requests" USING btree ("company_id","status");--> statement-breakpoint
CREATE INDEX "idx_billing_manual_requests_status_created" ON "billing_manual_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_billing_manual_requests_company_pending" ON "billing_manual_requests" USING btree ("company_id") WHERE "billing_manual_requests"."status" = 'pending';
--> statement-breakpoint

-- Workstream B3 — manual billing review queue.
-- Manual requests replace the provider-hosted checkout for this release.
-- Approval is performed only by an explicitly granted billing reviewer and
-- records both a request decision and an audited subscription update.

alter table public.billing_manual_requests enable row level security;
--> statement-breakpoint

revoke all on table public.billing_manual_requests from anon, authenticated;
revoke all on sequence public.billing_manual_requests_id_seq from anon, authenticated;
--> statement-breakpoint

drop trigger if exists audit_row_billing_manual_requests on public.billing_manual_requests;
create trigger audit_row_billing_manual_requests
after insert or update or delete on public.billing_manual_requests
for each row execute function public.audit_row_change();
--> statement-breakpoint

comment on table public.billing_manual_requests is 'Manual plan activation requests: Client Admin submissions and billing-reviewer decisions. Approval is audited in the same transaction as the subscription update.';
comment on column public.billing_manual_requests.payment_reference is 'Optional payment or transfer reference supplied by the requester for manual checking.';
comment on column public.billing_manual_requests.status is 'pending -> approved | rejected | withdrawn. Only pending requests are reviewable.';
comment on column public.users.billing_reviewer is 'Scoped manual-billing reviewer permission, independent of the primary role.';
