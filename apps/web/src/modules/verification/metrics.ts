export interface RawRevenuePeriod {
  periodStart: string;
  periodEnd: string;
  currencyCode: string;
  /** Recurring subscription revenue ONLY — never lifetime/12! */
  activeRecurringMrrMinor: number | null;
  activeSubscribers: number | null;
  grossSalesMinor: number;
  refundsMinor: number;
  disputesMinor: number;
  topCustomerRevenueMinor?: number;
  topFiveCustomerRevenueMinor?: number;
}

export interface ComputedRevenueMetrics {
  currencyCode: string;
  mrrMinor: number | null;
  arrMinor: number | null;
  grossSalesMinor: number;
  netRevenueMinor: number;
  refundsMinor: number;
  disputesMinor: number;
  activeSubscribers: number | null;
  refundRateBps: number;
  customerConcentrationTop1Bps: number | null;
  customerConcentrationTop5Bps: number | null;
  growthRateBps: number | null;
  consistencyScore: number;
  anomalyFlags: string[];
}

/**
 * Standardized revenue metric calculator.
 * IMPORTANT RULE: MRR is taken ONLY from actual recurring subscription revenue.
 * Never calculates MRR by dividing lifetime or total sales by 12.
 */
export function computeRevenueMetrics(
  periods: readonly RawRevenuePeriod[],
): ComputedRevenueMetrics {
  if (periods.length === 0) {
    throw new Error("At least one revenue period is required");
  }

  const latest = periods[periods.length - 1]!;
  const previous = periods.length >= 2 ? periods[periods.length - 2]! : null;

  const grossSalesMinor = Math.max(0, Math.round(latest.grossSalesMinor));
  const refundsMinor = Math.max(0, Math.round(latest.refundsMinor));
  const disputesMinor = Math.max(0, Math.round(latest.disputesMinor));
  const netRevenueMinor = grossSalesMinor - refundsMinor - disputesMinor;

  // Strictly recurring subscription MRR only (null if asset has no subscriptions)
  const mrrMinor =
    latest.activeRecurringMrrMinor !== null
      ? Math.max(0, Math.round(latest.activeRecurringMrrMinor))
      : null;
  const arrMinor = mrrMinor !== null ? mrrMinor * 12 : null;

  const refundRateBps =
    grossSalesMinor > 0
      ? Math.round((refundsMinor / grossSalesMinor) * 10000)
      : 0;

  const customerConcentrationTop1Bps =
    latest.topCustomerRevenueMinor !== undefined && grossSalesMinor > 0
      ? Math.round((latest.topCustomerRevenueMinor / grossSalesMinor) * 10000)
      : null;

  const customerConcentrationTop5Bps =
    latest.topFiveCustomerRevenueMinor !== undefined && grossSalesMinor > 0
      ? Math.round((latest.topFiveCustomerRevenueMinor / grossSalesMinor) * 10000)
      : null;

  let growthRateBps: number | null = null;
  if (previous) {
    const prevBase =
      previous.activeRecurringMrrMinor !== null && mrrMinor !== null
        ? previous.activeRecurringMrrMinor
        : previous.grossSalesMinor;
    const currBase =
      previous.activeRecurringMrrMinor !== null && mrrMinor !== null
        ? mrrMinor
        : grossSalesMinor;
    if (prevBase > 0) {
      growthRateBps = Math.round(((currBase - prevBase) / prevBase) * 10000);
    }
  }

  // Revenue consistency score (0..100 based on coefficient of variation across periods)
  let consistencyScore = 50;
  if (periods.length >= 2) {
    const series = periods.map((p) => p.grossSalesMinor - p.refundsMinor - p.disputesMinor);
    const mean = series.reduce((a, b) => a + b, 0) / series.length;
    if (mean > 0) {
      const variance =
        series.reduce((sum, val) => sum + (val - mean) ** 2, 0) / series.length;
      const cv = Math.sqrt(variance) / mean;
      consistencyScore = Math.max(0, Math.min(100, Math.round((1 - Math.min(cv, 1)) * 100)));
    } else {
      consistencyScore = 0;
    }
  }

  const anomalyFlags: string[] = [];
  if (refundRateBps >= 1000) anomalyFlags.push("high_refund_rate_gte_10pct");
  if (grossSalesMinor > 0 && disputesMinor / grossSalesMinor >= 0.01) {
    anomalyFlags.push("elevated_dispute_rate_gte_1pct");
  }
  if (growthRateBps !== null && growthRateBps >= 30000) {
    anomalyFlags.push("unusual_spike_gte_300pct");
  }
  if (customerConcentrationTop1Bps !== null && customerConcentrationTop1Bps >= 3500) {
    anomalyFlags.push("high_single_customer_concentration");
  }
  if (netRevenueMinor < 0) anomalyFlags.push("negative_net_revenue");

  return {
    currencyCode: latest.currencyCode,
    mrrMinor,
    arrMinor,
    grossSalesMinor,
    netRevenueMinor,
    refundsMinor,
    disputesMinor,
    activeSubscribers: latest.activeSubscribers,
    refundRateBps,
    customerConcentrationTop1Bps,
    customerConcentrationTop5Bps,
    growthRateBps,
    consistencyScore,
    anomalyFlags,
  };
}
