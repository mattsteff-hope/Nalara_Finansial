export const SUPPORT_PRIORITIES = ["P1", "P2", "P3"] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

export const SUPPORT_IMPACTS = ["critical", "blocked", "question"] as const;
export type SupportImpact = (typeof SUPPORT_IMPACTS)[number];

export const SUPPORT_STATUSES = ["open", "in_progress", "resolved"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export const SUPPORT_RESPONSE_BUSINESS_HOURS: Record<SupportPriority, number> = {
  P1: 4,
  P2: 8,
  P3: 16,
};

const PRIORITY_BY_IMPACT: Record<SupportImpact, SupportPriority> = {
  critical: "P1",
  blocked: "P2",
  question: "P3",
};

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const BUSINESS_START_HOUR = 9;
const BUSINESS_END_HOUR = 17;

function isBusinessDay(day: number) {
  return day !== 0 && day !== 6;
}

/**
 * P1/P2/P3 is derived from one structured answer, not a free-text guess.
 * The wording of the customer-facing impact options is what makes this safe.
 */
export function priorityForImpact(value: string): SupportPriority | null {
  if (value === "critical" || value === "blocked" || value === "question") {
    return PRIORITY_BY_IMPACT[value];
  }
  return null;
}

export function supportImpactFromValue(value: string): SupportImpact | null {
  if (value === "critical" || value === "blocked" || value === "question") return value;
  return null;
}

export function isSupportStatus(value: string): value is SupportStatus {
  return (SUPPORT_STATUSES as readonly string[]).includes(value);
}

function normalizeToBusinessOpen(localMs: number) {
  let cursor = localMs;
  for (let guard = 0; guard < 370; guard += 1) {
    const wall = new Date(cursor);
    const day = wall.getUTCDay();
    const hour = wall.getUTCHours();
    if (!isBusinessDay(day)) {
      const daysToMonday = day === 6 ? 2 : 1;
      cursor = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate() + daysToMonday, BUSINESS_START_HOUR);
      continue;
    }
    if (hour < BUSINESS_START_HOUR) {
      cursor = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate(), BUSINESS_START_HOUR);
      continue;
    }
    if (hour >= BUSINESS_END_HOUR) {
      cursor = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate() + 1, BUSINESS_START_HOUR);
      continue;
    }
    return cursor;
  }
  throw new Error("Unable to find a Jakarta business-hours opening.");
}

/**
 * Adds business hours in Asia/Jakarta, Mon-Fri 09:00-17:00 WIB.
 * Weekends are skipped. Indonesian public holidays are not encoded yet and
 * should be added with an operating calendar before the SLA is contractual.
 */
export function addJakartaBusinessHours(from: Date, businessHours: number): Date {
  if (!Number.isFinite(businessHours) || businessHours < 0) {
    throw new Error("businessHours must be a non-negative finite number.");
  }
  let remainingMs = businessHours * 60 * 60 * 1000;
  let localMs = normalizeToBusinessOpen(from.getTime() + WIB_OFFSET_MS);

  for (let guard = 0; guard < 366 && remainingMs > 0; guard += 1) {
    const wall = new Date(localMs);
    const closeMs = Date.UTC(
      wall.getUTCFullYear(),
      wall.getUTCMonth(),
      wall.getUTCDate(),
      BUSINESS_END_HOUR,
      0,
      0,
      0,
    );
    const availableMs = closeMs - localMs;
    if (remainingMs <= availableMs) {
      localMs += remainingMs;
      remainingMs = 0;
      break;
    }
    remainingMs -= availableMs;
    const nextOpen = Date.UTC(
      wall.getUTCFullYear(),
      wall.getUTCMonth(),
      wall.getUTCDate() + 1,
      BUSINESS_START_HOUR,
      0,
      0,
      0,
    );
    localMs = normalizeToBusinessOpen(nextOpen);
  }

  if (remainingMs > 0) throw new Error("Business-hour calculation exceeded its guard.");
  return new Date(localMs - WIB_OFFSET_MS);
}

export function supportResponseDueAt(createdAt: Date, priority: SupportPriority): Date {
  return addJakartaBusinessHours(createdAt, SUPPORT_RESPONSE_BUSINESS_HOURS[priority]);
}

export function isSupportOverdue(
  ticket: { firstResponseAt: Date | null; responseDueAt: Date; status: string },
  now = new Date(),
) {
  return (
    ticket.status !== "resolved" &&
    ticket.firstResponseAt === null &&
    ticket.responseDueAt.getTime() < now.getTime()
  );
}
