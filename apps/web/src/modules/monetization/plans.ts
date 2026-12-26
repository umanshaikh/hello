export type PlanCode =
  | "free"
  | "seller_pro"
  | "seller_business"
  | "buyer_pro"
  | "enterprise";

export interface PlanConfig {
  code: PlanCode;
  name: string;
  audience: "all" | "seller" | "buyer" | "enterprise";
  description: string;
  activeInBeta: boolean;
  /** Default minor units — authoritative runtime pricing lives in `subscription_plans` table. */
  defaultMonthlyMinorUsd: number;
  maxActiveListings: number;
  maxCompareListings: number;
  includesAiValuationQuota: number;
}

export const DEFAULT_PLAN_CONFIGS: Record<PlanCode, PlanConfig> = {
  free: {
    code: "free",
    name: "Free Beta",
    audience: "all",
    description: "Active launch plan with core buyer and seller capabilities.",
    activeInBeta: true,
    defaultMonthlyMinorUsd: 0,
    maxActiveListings: 3,
    maxCompareListings: 4,
    includesAiValuationQuota: 3,
  },
  seller_pro: {
    code: "seller_pro",
    name: "Seller Pro",
    audience: "seller",
    description: "Planned subscription for active founders exiting software businesses.",
    activeInBeta: false,
    defaultMonthlyMinorUsd: 0,
    maxActiveListings: 10,
    maxCompareListings: 4,
    includesAiValuationQuota: 20,
  },
  seller_business: {
    code: "seller_business",
    name: "Seller Business",
    audience: "seller",
    description: "Planned tier for studios and serial founders managing portfolios.",
    activeInBeta: false,
    defaultMonthlyMinorUsd: 0,
    maxActiveListings: 30,
    maxCompareListings: 4,
    includesAiValuationQuota: 60,
  },
  buyer_pro: {
    code: "buyer_pro",
    name: "Buyer Pro",
    audience: "buyer",
    description: "Planned subscription for repeat acquirers and search funds.",
    activeInBeta: false,
    defaultMonthlyMinorUsd: 0,
    maxActiveListings: 3,
    maxCompareListings: 4,
    includesAiValuationQuota: 30,
  },
  enterprise: {
    code: "enterprise",
    name: "Enterprise",
    audience: "enterprise",
    description: "Custom workspace plan for micro-PE firms and advisory teams.",
    activeInBeta: false,
    defaultMonthlyMinorUsd: 0,
    maxActiveListings: 100,
    maxCompareListings: 4,
    includesAiValuationQuota: 200,
  },
};

export function hasEntitlement(
  planCode: PlanCode,
  feature: "create_listing" | "compare_listings" | "ai_valuation",
  currentUsage: number,
): boolean {
  const cfg = DEFAULT_PLAN_CONFIGS[planCode] ?? DEFAULT_PLAN_CONFIGS.free;
  switch (feature) {
    case "create_listing":
      return currentUsage < cfg.maxActiveListings;
    case "compare_listings":
      return currentUsage <= cfg.maxCompareListings;
    case "ai_valuation":
      return currentUsage < cfg.includesAiValuationQuota;
  }
}

/**
 * Transparent commission calculator (rate in basis points, capped at 20%).
 * NOTE: Free Beta waives commissions (0 bps). Final fees require legal review.
 */
export function calculateSuccessFeeMinor(options: {
  dealValueMinor: number;
  rateBps: number;
}): number {
  const { dealValueMinor, rateBps } = options;
  if (dealValueMinor <= 0 || rateBps <= 0) return 0;
  const clampedBps = Math.min(2000, Math.round(rateBps));
  return Math.round((dealValueMinor * clampedBps) / 10000);
}
