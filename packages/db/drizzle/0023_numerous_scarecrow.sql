ALTER TABLE "pos_categories" ADD COLUMN "course" text DEFAULT 'Main' NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_order_lines" ADD COLUMN "course" text DEFAULT 'Main' NOT NULL;