ALTER TABLE "bills" ADD COLUMN "stamp_duty_stamped" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "stamp_duty_stamped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "stamp_duty_stamped" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "stamp_duty_stamped_at" timestamp with time zone;