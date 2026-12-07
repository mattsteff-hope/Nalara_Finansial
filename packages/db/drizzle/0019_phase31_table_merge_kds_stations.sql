ALTER TABLE "pos_orders" DROP CONSTRAINT "pos_orders_status_check";--> statement-breakpoint
ALTER TABLE "pos_categories" ADD COLUMN "station" text DEFAULT 'Kitchen' NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD COLUMN "merged_into_order_id" integer;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_merged_into_order_id_pos_orders_id_fk" FOREIGN KEY ("merged_into_order_id") REFERENCES "public"."pos_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_status_check" CHECK ("pos_orders"."status" IN ('Open','Completed','Voided','Cancelled','Merged'));
