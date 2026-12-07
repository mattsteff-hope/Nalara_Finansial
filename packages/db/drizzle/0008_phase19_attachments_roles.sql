CREATE TABLE "attachments" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" integer NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"data_url" text NOT NULL,
	"uploaded_by_user_id" text NOT NULL,
	"uploaded_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attachments_entity_type_check" CHECK ("attachments"."entity_type" IN ('invoice','bill','expense_claim'))
);
--> statement-breakpoint
ALTER TABLE "invites" DROP CONSTRAINT "invites_role_check";--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_role_check";--> statement-breakpoint
ALTER TABLE "invites" ALTER COLUMN "role" SET DEFAULT 'Bookkeeper';--> statement-breakpoint
-- Phase 19: fold the old flat 'Team Member' role into the new
-- segregation-of-duties ladder as 'Bookkeeper' (day-to-day data entry,
-- same access Team Member had before) before the narrower CHECK
-- constraints below would otherwise reject these existing rows.
UPDATE "users" SET "role" = 'Bookkeeper' WHERE "role" = 'Team Member';--> statement-breakpoint
UPDATE "invites" SET "role" = 'Bookkeeper' WHERE "role" = 'Team Member';--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_attachments_entity" ON "attachments" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "idx_attachments_company" ON "attachments" USING btree ("company_id");--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_role_check" CHECK ("invites"."role" IN ('Client Admin','Accountant','Bookkeeper','Viewer'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_check" CHECK ("users"."role" IN ('Client Admin','Accountant','Bookkeeper','Viewer','Nalara Platform Admin'));