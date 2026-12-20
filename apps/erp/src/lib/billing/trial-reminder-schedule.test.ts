import { describe, expect, it } from "vitest";
import {
  TRIAL_REMINDER_WINDOW_DAYS,
  isTrialReminderDue,
  type TrialReminderCandidate,
} from "./trial-reminder-schedule";

const NOW = new Date("2026-12-20T00:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

function candidate(overrides: Partial<TrialReminderCandidate> = {}): TrialReminderCandidate {
  return {
    planCode: "growth",
    status: "trialing",
    trialEndsAt: new Date(NOW.getTime() + 2 * DAY_MS),
    trialReminderSentAt: null,
    ...overrides,
  };
}

describe("trial-ending reminder schedule", () => {
  it("is due only inside the final three days of an active Growth trial", () => {
    expect(TRIAL_REMINDER_WINDOW_DAYS).toBe(3);
    expect(isTrialReminderDue(candidate(), NOW)).toBe(true);
    expect(isTrialReminderDue(candidate({ trialEndsAt: new Date(NOW.getTime() + 3 * DAY_MS) }), NOW)).toBe(true);
    expect(isTrialReminderDue(candidate({ trialEndsAt: new Date(NOW.getTime() + 4 * DAY_MS) }), NOW)).toBe(false);
    expect(isTrialReminderDue(candidate({ trialEndsAt: NOW }), NOW)).toBe(false);
    expect(isTrialReminderDue(candidate({ trialEndsAt: new Date(NOW.getTime() - DAY_MS) }), NOW)).toBe(false);
  });

  it("does not remind twice, other plans/statuses, or trials without an end", () => {
    expect(isTrialReminderDue(candidate({ trialReminderSentAt: NOW }), NOW)).toBe(false);
    expect(isTrialReminderDue(candidate({ planCode: "starter" }), NOW)).toBe(false);
    expect(isTrialReminderDue(candidate({ planCode: "legacy" }), NOW)).toBe(false);
    expect(isTrialReminderDue(candidate({ status: "active" }), NOW)).toBe(false);
    expect(isTrialReminderDue(candidate({ status: "past_due" }), NOW)).toBe(false);
    expect(isTrialReminderDue(candidate({ trialEndsAt: null }), NOW)).toBe(false);
  });
});
