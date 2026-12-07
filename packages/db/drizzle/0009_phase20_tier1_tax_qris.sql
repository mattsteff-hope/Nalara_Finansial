CREATE TABLE "company_tax_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"npwp" text,
	"is_pkp" boolean DEFAULT false NOT NULL,
	"pph_final_umkm_enabled" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_tax_settings_company_id_unique" UNIQUE("company_id")
);
--> statement-breakpoint
CREATE TABLE "efaktur_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"invoice_id" integer NOT NULL,
	"transaction_code" text DEFAULT '01' NOT NULL,
	"faktur_number" text,
	"buyer_npwp" text,
	"buyer_nik" text,
	"buyer_name" text NOT NULL,
	"buyer_address" text,
	"dpp_cents" bigint NOT NULL,
	"ppn_cents" bigint NOT NULL,
	"ppn_rate_bps" integer DEFAULT 1100 NOT NULL,
	"status" text DEFAULT 'Draft' NOT NULL,
	"payload_json" text,
	"filed_at" timestamp with time zone,
	"filed_by_user_id" text,
	"replaces_efaktur_id" integer,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "efaktur_transaction_code_check" CHECK ("efaktur_documents"."transaction_code" IN ('01','02','03','04','06','07','08','09')),
	CONSTRAINT "efaktur_status_check" CHECK ("efaktur_documents"."status" IN ('Draft','ReadyToFile','Filed','Replaced','Cancelled'))
);
--> statement-breakpoint
CREATE TABLE "payment_provider_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"provider" text DEFAULT 'mock' NOT NULL,
	"merchant_name" text,
	"deposit_account_id" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_provider_configs_company_id_unique" UNIQUE("company_id"),
	CONSTRAINT "payment_provider_configs_provider_check" CHECK ("payment_provider_configs"."provider" IN ('mock','xendit','midtrans'))
);
--> statement-breakpoint
CREATE TABLE "payment_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"invoice_id" integer NOT NULL,
	"provider" text NOT NULL,
	"provider_reference_id" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"qr_payload_text" text NOT NULL,
	"qr_image_data_url" text,
	"expires_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	"invoice_payment_id" integer,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_requests_status_check" CHECK ("payment_requests"."status" IN ('Pending','Paid','Expired','Cancelled'))
);
--> statement-breakpoint
CREATE TABLE "pph_final_umkm_payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"record_id" integer NOT NULL,
	"payment_date" date NOT NULL,
	"amount_cents" bigint NOT NULL,
	"paid_from_account_id" integer NOT NULL,
	"journal_entry_id" integer NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pph_final_umkm_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"period_month" date NOT NULL,
	"gross_revenue_cents" bigint NOT NULL,
	"tax_rate_bps" integer DEFAULT 50 NOT NULL,
	"tax_cents" bigint NOT NULL,
	"status" text DEFAULT 'Unpaid' NOT NULL,
	"journal_entry_id" integer NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pph_final_umkm_status_check" CHECK ("pph_final_umkm_records"."status" IN ('Unpaid','Paid','Voided'))
);
--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "pph23_applicable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "pph23_rate_bps" integer DEFAULT 200 NOT NULL;--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "pph23_cents" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "net_payable_cents" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Backfill: every pre-existing bill has pph23_cents = 0, so the amount
-- actually payable equals its original total_cents — never leave
-- net_payable_cents at the column default of 0 for these rows, or every
-- existing unpaid bill would read as already fully paid.
UPDATE "bills" SET "net_payable_cents" = "total_cents";--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "npwp" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "nik" text;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "npwp" text;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "ptkp_status" text DEFAULT 'TK0' NOT NULL;--> statement-breakpoint
ALTER TABLE "pay_runs" ADD COLUMN "total_pph21_cents" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "payslips" ADD COLUMN "pph21_cents" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "company_tax_settings" ADD CONSTRAINT "company_tax_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efaktur_documents" ADD CONSTRAINT "efaktur_documents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efaktur_documents" ADD CONSTRAINT "efaktur_documents_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efaktur_documents" ADD CONSTRAINT "efaktur_documents_filed_by_user_id_users_id_fk" FOREIGN KEY ("filed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efaktur_documents" ADD CONSTRAINT "efaktur_documents_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_provider_configs" ADD CONSTRAINT "payment_provider_configs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_provider_configs" ADD CONSTRAINT "payment_provider_configs_deposit_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("deposit_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_invoice_payment_id_invoice_payments_id_fk" FOREIGN KEY ("invoice_payment_id") REFERENCES "public"."invoice_payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pph_final_umkm_payments" ADD CONSTRAINT "pph_final_umkm_payments_record_id_pph_final_umkm_records_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."pph_final_umkm_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pph_final_umkm_payments" ADD CONSTRAINT "pph_final_umkm_payments_paid_from_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("paid_from_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pph_final_umkm_payments" ADD CONSTRAINT "pph_final_umkm_payments_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pph_final_umkm_payments" ADD CONSTRAINT "pph_final_umkm_payments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pph_final_umkm_records" ADD CONSTRAINT "pph_final_umkm_records_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pph_final_umkm_records" ADD CONSTRAINT "pph_final_umkm_records_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pph_final_umkm_records" ADD CONSTRAINT "pph_final_umkm_records_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_efaktur_company" ON "efaktur_documents" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_efaktur_invoice" ON "efaktur_documents" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_payment_requests_company" ON "payment_requests" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_payment_requests_invoice" ON "payment_requests" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_pph_final_umkm_payments_record" ON "pph_final_umkm_payments" USING btree ("record_id");--> statement-breakpoint
CREATE INDEX "idx_pph_final_umkm_company" ON "pph_final_umkm_records" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_pph_final_umkm_company_period" ON "pph_final_umkm_records" USING btree ("company_id","period_month");--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_ptkp_status_check" CHECK ("employees"."ptkp_status" IN ('TK0','TK1','TK2','TK3','K0','K1','K2','K3'));