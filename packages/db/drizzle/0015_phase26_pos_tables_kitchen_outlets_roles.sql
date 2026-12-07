CREATE TABLE "pos_tables" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"warehouse_id" integer NOT NULL,
	"name" text NOT NULL,
	"section" text,
	"seats" integer,
	"status" text DEFAULT 'Available' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_tables_status_check" CHECK ("pos_tables"."status" IN ('Available','Occupied','NeedsBill','Reserved'))
);
--> statement-breakpoint
ALTER TABLE "invites" DROP CONSTRAINT "invites_role_check";--> statement-breakpoint
ALTER TABLE "pos_orders" DROP CONSTRAINT "pos_orders_status_check";--> statement-breakpoint
ALTER TABLE "pos_orders" DROP CONSTRAINT "pos_orders_payment_method_check";--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_role_check";--> statement-breakpoint
ALTER TABLE "pos_orders" ALTER COLUMN "subtotal_cents" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "pos_orders" ALTER COLUMN "total_cents" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "pos_orders" ALTER COLUMN "payment_method" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ALTER COLUMN "deposit_account_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ALTER COLUMN "status" SET DEFAULT 'Open';--> statement-breakpoint
ALTER TABLE "pos_orders" ALTER COLUMN "journal_entry_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ALTER COLUMN "created_by_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_order_lines" ADD COLUMN "kitchen_status" text DEFAULT 'New' NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_order_lines" ADD COLUMN "sent_at" timestamp with time zone;--> statement-breakpoint
-- pos_orders.warehouse_id has to end up NOT NULL, but this migration can
-- run against a production database that already has completed sales
-- (Phase 22 shipped POS live), so it can't just add the column NOT NULL
-- outright, that fails outright on any existing row. Added nullable
-- first, then backfilled: any company with pre-existing pos_orders but
-- no warehouse yet gets a single 'Main' warehouse (the single-outlet
-- assumption every one of those legacy orders was already making), then
-- every existing order is pointed at its company's first warehouse,
-- only then is the column tightened to NOT NULL. A brand-new company
-- signing up after this migration has no pos_orders yet, so none of
-- this backfill runs for it.
ALTER TABLE "pos_orders" ADD COLUMN "warehouse_id" integer;--> statement-breakpoint
INSERT INTO "warehouses" ("company_id", "name", "is_active", "created_at")
SELECT DISTINCT po."company_id", 'Main', true, now()
FROM "pos_orders" po
WHERE NOT EXISTS (SELECT 1 FROM "warehouses" w WHERE w."company_id" = po."company_id");--> statement-breakpoint
UPDATE "pos_orders" po
SET "warehouse_id" = (SELECT w."id" FROM "warehouses" w WHERE w."company_id" = po."company_id" ORDER BY w."id" LIMIT 1)
WHERE po."warehouse_id" IS NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ALTER COLUMN "warehouse_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD COLUMN "table_id" integer;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD COLUMN "source" text DEFAULT 'Terminal' NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "warehouse_id" integer;--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "warehouses" ADD COLUMN "kiosk_token" text;--> statement-breakpoint
ALTER TABLE "pos_tables" ADD CONSTRAINT "pos_tables_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_tables" ADD CONSTRAINT "pos_tables_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_pos_tables_company" ON "pos_tables" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_pos_tables_warehouse" ON "pos_tables" USING btree ("warehouse_id");--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_table_id_pos_tables_id_fk" FOREIGN KEY ("table_id") REFERENCES "public"."pos_tables"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_pos_orders_warehouse" ON "pos_orders" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "idx_pos_orders_table" ON "pos_orders" USING btree ("table_id");--> statement-breakpoint
CREATE INDEX "idx_users_warehouse" ON "users" USING btree ("warehouse_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_warehouses_kiosk_token" ON "warehouses" USING btree ("kiosk_token");--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_role_check" CHECK ("invites"."role" IN ('Client Admin','Accountant','Bookkeeper','Viewer','Waiter','Kitchen'));--> statement-breakpoint
ALTER TABLE "pos_order_lines" ADD CONSTRAINT "pos_order_lines_kitchen_status_check" CHECK ("pos_order_lines"."kitchen_status" IN ('New','Sent','Preparing','Ready','Served'));--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_source_check" CHECK ("pos_orders"."source" IN ('Terminal','Kiosk'));--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_status_check" CHECK ("pos_orders"."status" IN ('Open','Completed','Voided','Cancelled'));--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_payment_method_check" CHECK ("pos_orders"."payment_method" IS NULL OR "pos_orders"."payment_method" IN ('Cash','Card','QRIS','Other'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_check" CHECK ("users"."role" IN ('Client Admin','Accountant','Bookkeeper','Viewer','Waiter','Kitchen','Nalara Platform Admin'));