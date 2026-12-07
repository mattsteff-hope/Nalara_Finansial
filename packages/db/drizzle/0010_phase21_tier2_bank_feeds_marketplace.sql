CREATE TABLE "bank_feed_provider_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"coa_account_id" integer NOT NULL,
	"provider" text DEFAULT 'mock' NOT NULL,
	"bank_name" text,
	"account_number_masked" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_synced_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_feed_provider_configs_provider_check" CHECK ("bank_feed_provider_configs"."provider" IN ('mock','brick','moota'))
);
--> statement-breakpoint
CREATE TABLE "bank_feed_transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"coa_account_id" integer NOT NULL,
	"provider" text NOT NULL,
	"provider_transaction_id" text NOT NULL,
	"transaction_date" date NOT NULL,
	"description" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"status" text DEFAULT 'Unmatched' NOT NULL,
	"matched_journal_entry_line_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_feed_transactions_status_check" CHECK ("bank_feed_transactions"."status" IN ('Unmatched','Matched','Ignored'))
);
--> statement-breakpoint
CREATE TABLE "marketplace_connector_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"marketplace" text NOT NULL,
	"provider" text DEFAULT 'mock' NOT NULL,
	"store_name" text,
	"revenue_account_id" integer NOT NULL,
	"fee_expense_account_id" integer NOT NULL,
	"deposit_account_id" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_synced_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "marketplace_connector_configs_marketplace_check" CHECK ("marketplace_connector_configs"."marketplace" IN ('shopee','tokopedia','tiktok_shop')),
	CONSTRAINT "marketplace_connector_configs_provider_check" CHECK ("marketplace_connector_configs"."provider" IN ('mock'))
);
--> statement-breakpoint
CREATE TABLE "marketplace_settlements" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"marketplace" text NOT NULL,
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
	CONSTRAINT "marketplace_settlements_status_check" CHECK ("marketplace_settlements"."status" IN ('Pending','Posted','Ignored'))
);
--> statement-breakpoint
ALTER TABLE "bank_feed_provider_configs" ADD CONSTRAINT "bank_feed_provider_configs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_feed_provider_configs" ADD CONSTRAINT "bank_feed_provider_configs_coa_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("coa_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_feed_transactions" ADD CONSTRAINT "bank_feed_transactions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_feed_transactions" ADD CONSTRAINT "bank_feed_transactions_coa_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("coa_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_feed_transactions" ADD CONSTRAINT "bank_feed_transactions_matched_journal_entry_line_id_journal_entry_lines_id_fk" FOREIGN KEY ("matched_journal_entry_line_id") REFERENCES "public"."journal_entry_lines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_connector_configs" ADD CONSTRAINT "marketplace_connector_configs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_connector_configs" ADD CONSTRAINT "marketplace_connector_configs_revenue_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("revenue_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_connector_configs" ADD CONSTRAINT "marketplace_connector_configs_fee_expense_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("fee_expense_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_connector_configs" ADD CONSTRAINT "marketplace_connector_configs_deposit_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("deposit_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_settlements" ADD CONSTRAINT "marketplace_settlements_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_settlements" ADD CONSTRAINT "marketplace_settlements_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketplace_settlements" ADD CONSTRAINT "marketplace_settlements_posted_by_user_id_users_id_fk" FOREIGN KEY ("posted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_bank_feed_provider_configs_company" ON "bank_feed_provider_configs" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_bank_feed_provider_configs_company_account" ON "bank_feed_provider_configs" USING btree ("company_id","coa_account_id");--> statement-breakpoint
CREATE INDEX "idx_bank_feed_transactions_company_account" ON "bank_feed_transactions" USING btree ("company_id","coa_account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_bank_feed_transactions_company_account_provider_txn" ON "bank_feed_transactions" USING btree ("company_id","coa_account_id","provider_transaction_id");--> statement-breakpoint
CREATE INDEX "idx_marketplace_connector_configs_company" ON "marketplace_connector_configs" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_marketplace_connector_configs_company_marketplace" ON "marketplace_connector_configs" USING btree ("company_id","marketplace");--> statement-breakpoint
CREATE INDEX "idx_marketplace_settlements_company_marketplace" ON "marketplace_settlements" USING btree ("company_id","marketplace");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_marketplace_settlements_company_marketplace_provider_id" ON "marketplace_settlements" USING btree ("company_id","marketplace","provider_settlement_id");