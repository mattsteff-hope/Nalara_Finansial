CREATE TABLE "loyalty_point_movements" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"customer_id" integer NOT NULL,
	"order_id" integer,
	"movement_type" text NOT NULL,
	"points" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"memo" text,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loyalty_point_movements_type_check" CHECK ("loyalty_point_movements"."movement_type" IN ('Earn','Redeem','Adjust'))
);
--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "loyalty_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "loyalty_earn_rate_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "loyalty_redeem_value_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "loyalty_points_balance" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD COLUMN "customer_id" integer;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD COLUMN "loyalty_points_earned" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_orders" ADD COLUMN "loyalty_points_redeemed" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loyalty_point_movements" ADD CONSTRAINT "loyalty_point_movements_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_point_movements" ADD CONSTRAINT "loyalty_point_movements_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_point_movements" ADD CONSTRAINT "loyalty_point_movements_order_id_pos_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."pos_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_point_movements" ADD CONSTRAINT "loyalty_point_movements_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_loyalty_movements_company" ON "loyalty_point_movements" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "idx_loyalty_movements_customer" ON "loyalty_point_movements" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "idx_loyalty_movements_order" ON "loyalty_point_movements" USING btree ("order_id");--> statement-breakpoint
ALTER TABLE "pos_orders" ADD CONSTRAINT "pos_orders_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_pos_orders_customer" ON "pos_orders" USING btree ("customer_id");