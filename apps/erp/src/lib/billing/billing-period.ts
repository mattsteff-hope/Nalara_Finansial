/**
 * Monthly billing-period arithmetic shared by provider adapters and the
 * dev-only mock checkout. Adds one UTC calendar month, clamping to the last
 * day of the target month.
 */
export function addOneMonthlyPeriod(start: Date): Date {
  if (Number.isNaN(start.getTime())) throw new RangeError("start must be a valid date.");

  const targetMonthIndex = start.getUTCMonth() + 1;
  const targetYear = start.getUTCFullYear() + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(start.getUTCDate(), daysInTargetMonth);

  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      targetDay,
      start.getUTCHours(),
      start.getUTCMinutes(),
      start.getUTCSeconds(),
      start.getUTCMilliseconds(),
    ),
  );
}
