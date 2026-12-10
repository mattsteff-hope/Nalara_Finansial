CREATE TABLE "pos_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"warehouse_id" integer NOT NULL,
	"tax_mode" text DEFAULT 'PB1' NOT NULL,
	"tax_rate_bps" integer DEFAULT 1000 NOT NULL,
	"prices_include_tax" boolean DEFAULT false NOT NULL,
	"service_charge_bps" integer DEFAULT 0 NOT NULL,
	"pax_required" boolean DEFAULT true NOT NULL,
	"shift_mode" text DEFAULT 'daily' NOT NULL,
	"receipt_header" text,
	"receipt_footer" text,
	"receipt_maps_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pos_settings_tax_mode_check" CHECK ("pos_settings"."tax_mode" IN ('PB1','PPN','NONE')),
	CONSTRAINT "pos_settings_shift_mode_check" CHECK ("pos_settings"."shift_mode" IN ('daily','per_shift'))
);
--> statement-breakpoint
ALTER TABLE "pos_orders" ADD COLUMN "covers" integer;--> statement-breakpoint
ALTER TABLE "pos_settings" ADD CONSTRAINT "pos_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_settings" ADD CONSTRAINT "pos_settings_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_pos_settings_warehouse" ON "pos_settings" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "idx_pos_settings_company" ON "pos_settings" USING btree ("company_id");