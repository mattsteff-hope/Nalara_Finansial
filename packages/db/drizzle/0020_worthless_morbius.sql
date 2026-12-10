CREATE TABLE "pos_recipe_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"menu_item_id" integer NOT NULL,
	"inventory_item_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_recipe_lines_quantity_check" CHECK ("pos_recipe_lines"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "pos_stock_receipt_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"receipt_id" integer NOT NULL,
	"inventory_item_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	"unit_cost_cents" bigint NOT NULL,
	"total_cost_cents" bigint NOT NULL,
	CONSTRAINT "pos_stock_receipt_lines_quantity_check" CHECK ("pos_stock_receipt_lines"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "pos_stock_receipts" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"warehouse_id" integer NOT NULL,
	"vendor_id" integer,
	"payment_account_id" integer NOT NULL,
	"memo" text,
	"total_cents" bigint DEFAULT 0 NOT NULL,
	"journal_entry_id" integer NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pos_stock_take_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"take_id" integer NOT NULL,
	"inventory_item_id" integer NOT NULL,
	"expected_quantity" integer NOT NULL,
	"counted_quantity" integer NOT NULL,
	"variance_quantity" integer NOT NULL,
	"unit_cost_cents" bigint NOT NULL,
	"variance_cents" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pos_stock_takes" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"warehouse_id" integer NOT NULL,
	"memo" text,
	"net_variance_cents" bigint DEFAULT 0 NOT NULL,
	"journal_entry_id" integer NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "inventory_items" ADD COLUMN "category" text DEFAULT 'Food' NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory_items" ADD COLUMN "par_level" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory_items" ADD COLUMN "reorder_quantity" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_recipe_lines" ADD CONSTRAINT "pos_recipe_lines_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_recipe_lines" ADD CONSTRAINT "pos_recipe_lines_menu_item_id_pos_menu_items_id_fk" FOREIGN KEY ("menu_item_id") REFERENCES "public"."pos_menu_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_recipe_lines" ADD CONSTRAINT "pos_recipe_lines_inventory_item_id_inventory_items_id_fk" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_receipt_lines" ADD CONSTRAINT "pos_stock_receipt_lines_receipt_id_pos_stock_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."pos_stock_receipts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_receipt_lines" ADD CONSTRAINT "pos_stock_receipt_lines_inventory_item_id_inventory_items_id_fk" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_receipts" ADD CONSTRAINT "pos_stock_receipts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_receipts" ADD CONSTRAINT "pos_stock_receipts_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_receipts" ADD CONSTRAINT "pos_stock_receipts_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_receipts" ADD CONSTRAINT "pos_stock_receipts_payment_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("payment_account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_receipts" ADD CONSTRAINT "pos_stock_receipts_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_receipts" ADD CONSTRAINT "pos_stock_receipts_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_take_lines" ADD CONSTRAINT "pos_stock_take_lines_take_id_pos_stock_takes_id_fk" FOREIGN KEY ("take_id") REFERENCES "public"."pos_stock_takes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_take_lines" ADD CONSTRAINT "pos_stock_take_lines_inventory_item_id_inventory_items_id_fk" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_takes" ADD CONSTRAINT "pos_stock_takes_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_takes" ADD CONSTRAINT "pos_stock_takes_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_takes" ADD CONSTRAINT "pos_stock_takes_journal_entry_id_journal_entries_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_stock_takes" ADD CONSTRAINT "pos_stock_takes_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_pos_recipe_lines_company" ON "pos_recipe_lines" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_pos_recipe_lines_menu" ON "pos_recipe_lines" USING btree ("menu_item_id");--> statement-breakpoint
CREATE INDEX "idx_pos_recipe_lines_inventory" ON "pos_recipe_lines" USING btree ("inventory_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_pos_recipe_lines_menu_item" ON "pos_recipe_lines" USING btree ("menu_item_id","inventory_item_id");--> statement-breakpoint
CREATE INDEX "idx_pos_stock_receipt_lines_receipt" ON "pos_stock_receipt_lines" USING btree ("receipt_id");--> statement-breakpoint
CREATE INDEX "idx_pos_stock_receipts_company" ON "pos_stock_receipts" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_pos_stock_receipts_warehouse" ON "pos_stock_receipts" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "idx_pos_stock_take_lines_take" ON "pos_stock_take_lines" USING btree ("take_id");--> statement-breakpoint
CREATE INDEX "idx_pos_stock_takes_company" ON "pos_stock_takes" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_pos_stock_takes_warehouse" ON "pos_stock_takes" USING btree ("warehouse_id");