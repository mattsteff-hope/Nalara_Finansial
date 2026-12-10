ALTER TABLE "pos_orders" ADD COLUMN "is_imported" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD COLUMN "external_ref" text;--> statement-breakpoint
CREATE INDEX "idx_pos_order_lines_menu_item" ON "pos_order_lines" USING btree ("menu_item_id");--> statement-breakpoint
CREATE INDEX "idx_pos_orders_report" ON "pos_orders" USING btree ("company_id","warehouse_id","closed_at");