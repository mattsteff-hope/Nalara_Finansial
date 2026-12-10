CREATE TABLE "pos_floor_layouts" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"warehouse_id" integer NOT NULL,
	"image_data" text NOT NULL,
	"image_width" integer DEFAULT 0 NOT NULL,
	"image_height" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pos_tables" ADD COLUMN "floor_x" real;--> statement-breakpoint
ALTER TABLE "pos_tables" ADD COLUMN "floor_y" real;--> statement-breakpoint
ALTER TABLE "pos_tables" ADD COLUMN "rotation" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_floor_layouts" ADD CONSTRAINT "pos_floor_layouts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_floor_layouts" ADD CONSTRAINT "pos_floor_layouts_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_pos_floor_layouts_warehouse" ON "pos_floor_layouts" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "idx_pos_floor_layouts_company" ON "pos_floor_layouts" USING btree ("company_id");