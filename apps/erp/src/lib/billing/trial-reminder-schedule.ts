/**
 * Pure scheduling rule for the one-time Growth trial-ending reminder. Kept
 * separate from the database/email job so the window is unit-testable.
 */
export const TRIAL_REMINDER_WINDOW_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export type TrialReminderCandidate = {
  planCode: string;
  status: string;
  trialEndsAt: Date | null;
  trialReminderSentAt: Date | null;
};

/**
 * Send one reminder when a Growth trial is still active and will end within
 * the next three days. A trial that is already over, already reminded, or on
 * another plan/status is not due.
 */
export function isTrialReminderDue(candidate: TrialReminderCandidate, now: Date): boolean {
  if (candidate.planCode !== "growth" || candidate.status !== "trialing") return false;
  if (candidate.trialReminderSentAt !== null || candidate.trialEndsAt === null) return false;
  const nowMs = now.getTime();
  const endMs = candidate.trialEndsAt.getTime();
  if (!Number.isFinite(nowMs) || !Number.isFinite(endMs)) return false;
  return endMs > nowMs && endMs <= nowMs + TRIAL_REMINDER_WINDOW_DAYS * DAY_MS;
}
