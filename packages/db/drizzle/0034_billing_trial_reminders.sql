ALTER TABLE "company_subscriptions" ADD COLUMN "trial_reminder_sent_at" timestamp with time zone;
COMMENT ON COLUMN "company_subscriptions"."trial_reminder_sent_at" IS 'Set once a trial-ending reminder is claimed for delivery; NULL for legacy, paid or unsent trials.';
