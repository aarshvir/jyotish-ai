import { describe, expect, it } from 'vitest';
import { isDurableCompleteReport, minForecastDaysForPlan } from './forecastDayCount';

describe('minForecastDaysForPlan', () => {
  it('requires 1 day for free/preview', () => {
    expect(minForecastDaysForPlan('free')).toBe(1);
    expect(minForecastDaysForPlan('preview')).toBe(1);
  });

  it('requires 30 days for monthly / annual / monthly_upgrade', () => {
    expect(minForecastDaysForPlan('monthly')).toBe(30);
    expect(minForecastDaysForPlan('annual')).toBe(30);
    expect(minForecastDaysForPlan('monthly_upgrade')).toBe(30);
  });

  it('requires 7 days for 7day and unknown', () => {
    expect(minForecastDaysForPlan('7day')).toBe(7);
    expect(minForecastDaysForPlan('')).toBe(7);
    expect(minForecastDaysForPlan(null)).toBe(7);
  });
});

describe('isDurableCompleteReport', () => {
  const days = (n: number) => ({ days: Array.from({ length: n }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, '0')}` })) });

  it('treats a finished monthly forecast as durable so a queued second run cannot overwrite it', () => {
    expect(isDurableCompleteReport('complete', days(30), 'monthly')).toBe(true);
    expect(isDurableCompleteReport('complete', days(30), 'annual')).toBe(true);
  });

  it('lets a short complete stub regenerate after payment or an explicit restart', () => {
    expect(isDurableCompleteReport('complete', days(1), 'monthly')).toBe(false);
    expect(isDurableCompleteReport('complete', days(1), 'preview')).toBe(true);
  });

  it('does not skip a report that is still generating', () => {
    expect(isDurableCompleteReport('generating', days(30), 'monthly')).toBe(false);
    expect(isDurableCompleteReport('error', days(30), 'monthly')).toBe(false);
  });
});
