/**
 * Two DIFFERENT questions live on `reports.payment_status`. Conflating them is how
 * promo-entitled buyers ended up locked out of the monthly upgrade.
 *
 *  - "Is this report entitled to paid content?"  → isEntitledPaymentStatus()
 *      'paid'   — a completed Ziina payment
 *      'promo'  — a server-validated 100%-off code (redemption already booked)
 *      'bypass' — an admin/e2e grant. NEVER client-settable: RLS rejects
 *                 browser writes of paid/promo/bypass, and
 *                 clientWritablePaymentStatus() collapses anything entitled
 *                 to 'unpaid' before the report page inserts a row. reports/start
 *                 also collapses a client-claimed non-'free' status to 'unpaid'.
 *
 *  - "Did money actually change hands?"          → hasPaidMoney()
 *      'paid' only. Use for revenue counts, CRM `paidEver`, founder digests —
 *      anywhere a promo/admin grant must NOT read as revenue.
 */

export const ENTITLED_PAYMENT_STATUSES = ['paid', 'promo', 'bypass'] as const;

export type EntitledPaymentStatus = (typeof ENTITLED_PAYMENT_STATUSES)[number];

/** Entitled to paid report content (bought it, redeemed a 100% code, or was granted it). */
export function isEntitledPaymentStatus(status: string | null | undefined): boolean {
  return (ENTITLED_PAYMENT_STATUSES as readonly string[]).includes((status ?? '').trim());
}

/** Real revenue only. NOT an entitlement check — a promo user is entitled but has paid nothing. */
export function hasPaidMoney(status: string | null | undefined): boolean {
  return (status ?? '').trim() === 'paid';
}

/**
 * Statuses a browser (anon-key + RLS) may persist on `reports`.
 * 'paid' / 'promo' / 'bypass' are service-role grants only — the #208 Ask/upgrade
 * gates treat them as entitled, so a client write of 'bypass' was a free unlock.
 */
export function clientWritablePaymentStatus(
  status: string | null | undefined,
): 'free' | 'unpaid' {
  return (status ?? '').trim() === 'free' ? 'free' : 'unpaid';
}

/**
 * How an admin-supplied `payment_status` on POST /api/reports/start is applied.
 *
 * Admins may grant `paid` / `promo` / `bypass` on purpose. The report page cannot:
 * it always posts `clientWritablePaymentStatus`, which is `unpaid` or `free`.
 * Treating that collapsed value as the grant replaces a real one, and the payment
 * reconcile cron only re-scans pending Ziina rows, so the report stays unpaid.
 */
export type AdminPaymentDecision =
  | { action: 'use'; status: string }
  | { action: 'keep-grant'; status: string };

export function adminPaymentStatusDecision(
  requested: string | null | undefined,
  existing: string | null | undefined,
): AdminPaymentDecision | null {
  if (typeof requested !== 'string') return null;
  const next = requested.trim();
  if (!next) return null;
  if (isEntitledPaymentStatus(next) || !isEntitledPaymentStatus(existing)) {
    return { action: 'use', status: next };
  }
  return { action: 'keep-grant', status: (existing ?? '').trim() };
}

/**
 * Provider written by reports/start. A retry that keeps an already-paid row must
 * not relabel a subscription grant as a new Ziina charge.
 */
export function paymentProviderForReportStart(args: {
  trustedPaymentStatus: string;
  subscriptionGranted: boolean;
  existingPaymentStatus: string | null | undefined;
  existingPaymentProvider: string | null | undefined;
}): string | null {
  if (args.trustedPaymentStatus !== 'paid') return args.existingPaymentProvider ?? null;
  if (args.subscriptionGranted) return 'subscription';
  if ((args.existingPaymentStatus ?? '').trim() === 'paid' && args.existingPaymentProvider) {
    return args.existingPaymentProvider;
  }
  return 'ziina';
}
