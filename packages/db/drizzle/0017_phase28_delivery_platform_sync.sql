CREATE TABLE "delivery_provider_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"platform" text NOT NULL,
	"provider" text DEFAULT 'mock' NOT NULL,
	"store_name" text,
	"revenue_account_id" integer NOT NULL,
	"fee_expense_account_id" integer NOT NULL,
	"deposit_account_id" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_synced_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_provider_configs_platform_check" CHECK ("delivery_provider_configs"."platform" IN ('gofood','grabfood')),
	CONSTRAINT "delivery_provider_configs_provider_check" CHECK ("delivery_provider_configs"."provider" IN ('mock'))
);
--> statement-breakpoint
CREATE TABLE "delivery_settlements" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"platform" text NOT NULL,
	"provider_settlement_id" text NOT NULL,
	"settlement_date" date NOT NULL,
	"order_reference" text NOT NULL,
	"gross_sales_cents" bigint NOT NULL,
	"commission_fee_cents" bigint NOT NULL,
	"other_fee_cents" bigint DEFAULT 0 NOT NULL,
	"net_payout_cents" bigint NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"journal_entry_id" integer,
	"posted_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_settlements_status_check" CHECK ("delivery_settlements"."status" IN ('Pending','Posted','Ignored'))
);
--> statement-breakpoint
ALTER TABLE "delivery_provider_configs" ADD CONSTRAINT "delivery_provider_configs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_provider_configs" ADD CONSTRAINT "delivery_provider_configs_revenue_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("revenue_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_provider_configs" ADD CONSTRAINT "delivery_provider_configs_fee_expense_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("fee_expense_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_provider_configs" ADD CONSTRAINT "delivery_provider_configs_deposit_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("deposit_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_settlements" ADD CONSTRAINT "delivery_settlements_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_settlements" ADD CONSTRAINT "delivery_settlements_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_settlements" ADD CONSTRAINT "delivery_settlements_posted_by_user_id_users_id_fk" FOREIGN KEY ("posted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_delivery_provider_configs_company" ON "delivery_provider_configs" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_delivery_provider_configs_company_platform" ON "delivery_provider_configs" USING btree ("company_id","platform");--> statement-breakpoint
CREATE INDEX "idx_delivery_settlements_company_platform" ON "delivery_settlements" USING btree ("company_id","platform");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_delivery_settlements_company_platform_provider_id" ON "delivery_settlements" USING btree ("company_id","platform","provider_settlement_id");