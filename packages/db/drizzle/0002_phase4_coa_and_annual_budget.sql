CREATE TABLE "chart_of_accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_id" text NOT NULL,
	"account_type" text NOT NULL,
	"category" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chart_of_accounts_account_type_check" CHECK ("chart_of_accounts"."account_type" IN ('Asset','Liability','Equity','Revenue','Expense'))
);
--> statement-breakpoint
CREATE TABLE "company_budget_actuals" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_budget_line_id" integer NOT NULL,
	"spend_date" date NOT NULL,
	"amount_cents" bigint NOT NULL,
	"note" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_budget_actuals_source_check" CHECK ("company_budget_actuals"."source" IN ('manual','import'))
);
--> statement-breakpoint
CREATE TABLE "company_budget_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"fiscal_year" text NOT NULL,
	"coa_account_id" integer NOT NULL,
	"budget_cents" bigint DEFAULT 0 NOT NULL,
	"notes" text,
	"status" text DEFAULT 'Pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_budget_lines_status_check" CHECK ("company_budget_lines"."status" IN ('Approved','Pending','Review','Rejected'))
);
--> statement-breakpoint
CREATE TABLE "emergency_budget_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"fiscal_year" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"decided_by_user_id" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "emergency_budget_requests_status_check" CHECK ("emergency_budget_requests"."status" IN ('Pending','Approved','Rejected'))
);
--> statement-breakpoint
ALTER TABLE "budget_lines" ADD COLUMN "is_auto_contingency" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "currency" text DEFAULT 'IDR' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "contingency_percent" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "chart_of_accounts" ADD CONSTRAINT "chart_of_accounts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_budget_actuals" ADD CONSTRAINT "company_budget_actuals_company_budget_line_id_company_budget_lines_id_fk" FOREIGN KEY ("company_budget_line_id") REFERENCES "public"."company_budget_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_budget_lines" ADD CONSTRAINT "company_budget_lines_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_budget_lines" ADD CONSTRAINT "company_budget_lines_coa_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("coa_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergency_budget_requests" ADD CONSTRAINT "emergency_budget_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergency_budget_requests" ADD CONSTRAINT "emergency_budget_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergency_budget_requests" ADD CONSTRAINT "emergency_budget_requests_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_coa_company" ON "chart_of_accounts" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chart_of_accounts_company_code_key" ON "chart_of_accounts" USING btree ("company_id","code");--> statement-breakpoint
CREATE INDEX "idx_company_budget_actuals_line" ON "company_budget_actuals" USING btree ("company_budget_line_id");--> statement-breakpoint
CREATE INDEX "idx_company_budget_lines_company_fy" ON "company_budget_lines" USING btree ("company_id","fiscal_year");--> statement-breakpoint
CREATE UNIQUE INDEX "company_budget_lines_company_fy_account_key" ON "company_budget_lines" USING btree ("company_id","fiscal_year","coa_account_id");--> statement-breakpoint
CREATE INDEX "idx_emergency_requests_company" ON "emergency_budget_requests" USING btree ("company_id");--> statement-breakpoint
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_status_check" CHECK ("budget_lines"."status" IN ('Approved','Pending','Review','Rejected'));--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_contingency_percent_check" CHECK ("projects"."contingency_percent" >= 0 AND "projects"."contingency_percent" <= 100);