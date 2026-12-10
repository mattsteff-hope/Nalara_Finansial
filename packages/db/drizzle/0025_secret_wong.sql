ALTER TABLE "attachments" ALTER COLUMN "data_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "object_key" text;