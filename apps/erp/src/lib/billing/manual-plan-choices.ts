export type ManualPlanCode = "starter" | "growth";

export const MANUAL_PLAN_CODES: readonly ManualPlanCode[] = ["starter", "growth"];

const PLAN_ORDER: Record<ManualPlanCode, number> = { starter: 0, growth: 1 };

export function isManualPlanCode(value: string): value is ManualPlanCode {
  return value === "starter" || value === "growth";
}

/**
 * Which public plans the Billing & plan page offers for the company's current
 * state. Legacy access is never offered a paid downgrade. Trial/past-due/
 * cancelled companies can choose both public plans; an active company is only
 * offered upgrades, never a downgrade/reset of its paid period.
 */
export function getAvailableManualPlanCodes(input: {
  planCode: string;
  effectiveStatus: string;
}): ManualPlanCode[] {
  if (input.planCode === "legacy") return [];
  if (input.effectiveStatus !== "active") return [...MANUAL_PLAN_CODES];
  if (!isManualPlanCode(input.planCode)) return [];
  const currentRank = PLAN_ORDER[input.planCode];
  return MANUAL_PLAN_CODES.filter((code) => PLAN_ORDER[code] > currentRank);
}
