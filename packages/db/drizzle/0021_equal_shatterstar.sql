CREATE TABLE "pos_day_closes" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"warehouse_id" integer NOT NULL,
	"business_date" date NOT NULL,
	"order_count" integer DEFAULT 0 NOT NULL,
	"sales_cents" bigint DEFAULT 0 NOT NULL,
	"cash_sales_cents" bigint DEFAULT 0 NOT NULL,
	"card_sales_cents" bigint DEFAULT 0 NOT NULL,
	"qris_sales_cents" bigint DEFAULT 0 NOT NULL,
	"other_sales_cents" bigint DEFAULT 0 NOT NULL,
	"discount_cents" bigint DEFAULT 0 NOT NULL,
	"ppn_cents" bigint DEFAULT 0 NOT NULL,
	"cogs_cents" bigint DEFAULT 0 NOT NULL,
	"stock_variance_cents" bigint DEFAULT 0 NOT NULL,
	"opening_float_cents" bigint DEFAULT 0 NOT NULL,
	"expected_cash_cents" bigint DEFAULT 0 NOT NULL,
	"counted_cash_cents" bigint DEFAULT 0 NOT NULL,
	"variance_cents" bigint DEFAULT 0 NOT NULL,
	"journal_entry_id" integer,
	"checked_by" text,
	"memo" text,
	"closed_by_user_id" text NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pos_day_closes" ADD CONSTRAINT "pos_day_closes_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_day_closes" ADD CONSTRAINT "pos_day_closes_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_day_closes" ADD CONSTRAINT "pos_day_closes_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_day_closes" ADD CONSTRAINT "pos_day_closes_closed_by_user_id_users_id_fk" FOREIGN KEY ("closed_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_pos_day_closes_company" ON "pos_day_closes" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_pos_day_closes_warehouse" ON "pos_day_closes" USING btree ("warehouse_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_pos_day_closes_warehouse_date" ON "pos_day_closes" USING btree ("warehouse_id","business_date");