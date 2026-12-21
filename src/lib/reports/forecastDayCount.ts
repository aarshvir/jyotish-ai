/**
 * Minimum persisted forecast days expected for a report plan.
 * Used to decide whether a "complete" row is durable enough to skip
 * post-payment regeneration (free/preview stores only 1 sample day).
 */
export function minForecastDaysForPlan(planType: string | null | undefined): number {
  const p = (planType ?? '').trim().toLowerCase();
  if (p === 'free' || p === 'preview') return 1;
  if (p === 'monthly' || p === 'annual' || p === 'monthly_upgrade') return 30;
  // 7day and unknown forecast SKUs
  return 7;
}

/**
 * A finished report whose stored horizon already matches the plan must not be
 * regenerated. Heal / reconcile can queue a second Inngest run after 90 minutes;
 * once the first run has saved `complete`, that second run has to leave the row
 * alone. A short complete stub (free/preview, or a paid plan still holding
 * preview days) is not durable and may still be regenerated.
 */
export function isDurableCompleteReport(
  status: string | null | undefined,
  reportData: unknown,
  planType: string | null | undefined,
): boolean {
  if ((status ?? '').trim() !== 'complete') return false;
  const days = (reportData as { days?: unknown } | null | undefined)?.days;
  const dayCount = Array.isArray(days) ? days.length : 0;
  return dayCount >= minForecastDaysForPlan(planType);
}
