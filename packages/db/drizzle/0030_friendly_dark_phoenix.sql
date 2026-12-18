CREATE INDEX IF NOT EXISTS "idx_inventory_movements_cogs" ON "inventory_movements" USING btree ("company_id","warehouse_id","movement_type","reference_type","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_movements_list" ON "inventory_movements" USING btree ("company_id","warehouse_id","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_stock_warehouse" ON "inventory_stock" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_day_closes_report" ON "pos_day_closes" USING btree ("company_id","warehouse_id","business_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_orders_native_report" ON "pos_orders" USING btree ("company_id","warehouse_id","closed_at") WHERE "pos_orders"."status" = 'Completed' AND "pos_orders"."is_imported" = false;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_orders_imported_report" ON "pos_orders" USING btree ("company_id","warehouse_id","closed_at") WHERE "pos_orders"."is_imported" = true;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_orders_open" ON "pos_orders" USING btree ("company_id","warehouse_id") WHERE "pos_orders"."status" = 'Open';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_orders_history" ON "pos_orders" USING btree ("company_id","warehouse_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_shifts_open" ON "pos_shifts" USING btree ("company_id","warehouse_id") WHERE "pos_shifts"."status" = 'Open';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_shifts_history" ON "pos_shifts" USING btree ("company_id","warehouse_id","closed_at") WHERE "pos_shifts"."status" = 'Closed';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_stock_receipts_list" ON "pos_stock_receipts" USING btree ("company_id","warehouse_id","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_stock_takes_report" ON "pos_stock_takes" USING btree ("company_id","warehouse_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pos_stock_takes_list" ON "pos_stock_takes" USING btree ("company_id","warehouse_id","id");