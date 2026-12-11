CREATE TABLE "pos_shifts" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"warehouse_id" integer NOT NULL,
	"status" text DEFAULT 'Open' NOT NULL,
	"opened_by_user_id" text NOT NULL,
	"opened_by_name" text NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"opening_float_cents" bigint DEFAULT 0 NOT NULL,
	"closed_by_user_id" text,
	"closed_by_name" text,
	"closed_at" timestamp with time zone,
	"counted_cash_cents" bigint,
	"expected_cash_cents" bigint,
	"variance_cents" bigint,
	"notes" text,
	CONSTRAINT "pos_shifts_status_check" CHECK ("pos_shifts"."status" IN ('Open','Closed'))
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "pos_pin_hash" text;--> statement-breakpoint
ALTER TABLE "pos_shifts" ADD CONSTRAINT "pos_shifts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_shifts" ADD CONSTRAINT "pos_shifts_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_shifts" ADD CONSTRAINT "pos_shifts_opened_by_user_id_users_id_fk" FOREIGN KEY ("opened_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_shifts" ADD CONSTRAINT "pos_shifts_closed_by_user_id_users_id_fk" FOREIGN KEY ("closed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_pos_shifts_company" ON "pos_shifts" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_pos_shifts_warehouse" ON "pos_shifts" USING btree ("warehouse_id");