import { describe, it, expect } from 'vitest';
import {
  isEntitledPaymentStatus,
  hasPaidMoney,
  clientWritablePaymentStatus,
  adminPaymentStatusDecision,
  paymentProviderForReportStart,
} from './entitlement';

describe('isEntitledPaymentStatus — may this report show paid content?', () => {
  it('accepts every status that represents a granted report', () => {
    expect(isEntitledPaymentStatus('paid')).toBe(true);
    expect(isEntitledPaymentStatus('promo')).toBe(true);
    expect(isEntitledPaymentStatus('bypass')).toBe(true);
  });

  it('rejects unpaid / free / missing statuses — the paywall still holds', () => {
    expect(isEntitledPaymentStatus('unpaid')).toBe(false);
    expect(isEntitledPaymentStatus('free')).toBe(false);
    expect(isEntitledPaymentStatus('pending')).toBe(false);
    expect(isEntitledPaymentStatus('')).toBe(false);
    expect(isEntitledPaymentStatus(null)).toBe(false);
    expect(isEntitledPaymentStatus(undefined)).toBe(false);
    expect(isEntitledPaymentStatus('PAID')).toBe(false);
  });
});

describe('hasPaidMoney — did revenue actually happen?', () => {
  it('counts only a real completed payment', () => {
    expect(hasPaidMoney('paid')).toBe(true);
    expect(hasPaidMoney('promo')).toBe(false);
    expect(hasPaidMoney('bypass')).toBe(false);
    expect(hasPaidMoney(null)).toBe(false);
  });

  it('is strictly narrower than entitlement (the distinction the upgrade bug collapsed)', () => {
    for (const s of ['promo', 'bypass']) {
      expect(isEntitledPaymentStatus(s)).toBe(true);
      expect(hasPaidMoney(s)).toBe(false);
    }
  });
});

describe('clientWritablePaymentStatus — what the browser is allowed to persist', () => {
  it('keeps a free/preview insert as free', () => {
    expect(clientWritablePaymentStatus('free')).toBe('free');
  });

  it('never lets the browser persist an entitled status (#208 bypass self-grant)', () => {
    for (const s of ['bypass', 'paid', 'promo', 'unpaid', 'pending', '', null, undefined, 'PAID']) {
      expect(clientWritablePaymentStatus(s), String(s)).toBe('unpaid');
    }
  });
});

describe('adminPaymentStatusDecision — report-page retries must not revoke a grant', () => {
  it('keeps a paid, promo, or bypass grant when the browser sends the collapsed status', () => {
    for (const existing of ['paid', 'promo', 'bypass']) {
      expect(adminPaymentStatusDecision('unpaid', existing)).toEqual({ action: 'keep-grant', status: existing });
      expect(adminPaymentStatusDecision('free', existing)).toEqual({ action: 'keep-grant', status: existing });
      expect(adminPaymentStatusDecision(clientWritablePaymentStatus(existing), existing)).toEqual({
        action: 'keep-grant',
        status: existing,
      });
    }
  });

  it('still lets an admin set an entitled status, including on a new unpaid row', () => {
    expect(adminPaymentStatusDecision('paid', 'unpaid')).toEqual({ action: 'use', status: 'paid' });
    expect(adminPaymentStatusDecision('bypass', null)).toEqual({ action: 'use', status: 'bypass' });
    expect(adminPaymentStatusDecision(' promo ', 'unpaid')).toEqual({ action: 'use', status: 'promo' });
  });

  it('uses a non-entitled status only when the row has no grant yet', () => {
    expect(adminPaymentStatusDecision('unpaid', 'unpaid')).toEqual({ action: 'use', status: 'unpaid' });
    expect(adminPaymentStatusDecision('unpaid', null)).toEqual({ action: 'use', status: 'unpaid' });
    expect(adminPaymentStatusDecision('free', undefined)).toEqual({ action: 'use', status: 'free' });
    expect(adminPaymentStatusDecision('', 'paid')).toBeNull();
    expect(adminPaymentStatusDecision(undefined, 'paid')).toBeNull();
  });
});

describe('paymentProviderForReportStart', () => {
  it('keeps the provider already stored on a paid row', () => {
    expect(paymentProviderForReportStart({
      trustedPaymentStatus: 'paid',
      subscriptionGranted: false,
      existingPaymentStatus: 'paid',
      existingPaymentProvider: 'subscription',
    })).toBe('subscription');
  });

  it('labels a new paid grant as ziina, and a fresh subscription grant as subscription', () => {
    expect(paymentProviderForReportStart({
      trustedPaymentStatus: 'paid',
      subscriptionGranted: false,
      existingPaymentStatus: 'unpaid',
      existingPaymentProvider: null,
    })).toBe('ziina');
    expect(paymentProviderForReportStart({
      trustedPaymentStatus: 'paid',
      subscriptionGranted: true,
      existingPaymentStatus: 'unpaid',
      existingPaymentProvider: null,
    })).toBe('subscription');
  });

  it('leaves the stored provider alone when the status is not a new paid grant', () => {
    expect(paymentProviderForReportStart({
      trustedPaymentStatus: 'promo',
      subscriptionGranted: false,
      existingPaymentStatus: 'promo',
      existingPaymentProvider: null,
    })).toBeNull();
  });
});
