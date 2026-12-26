export type RevenueConnectorId =
  | "stripe"
  | "razorpay"
  | "paddle"
  | "lemonsqueezy";

export interface RevenueConnectorMeta {
  id: RevenueConnectorId;
  name: string;
  regionFocus: string;
  status: "ready_awaiting_credentials" | "planned_extension";
  authModel: string;
  minimumScopes: string[];
  allowedApiHosts: string[];
}

export const REVENUE_CONNECTORS: Record<RevenueConnectorId, RevenueConnectorMeta> = {
  stripe: {
    id: "stripe",
    name: "Stripe",
    regionFocus: "Global",
    status: "ready_awaiting_credentials",
    authModel: "Stripe Connect OAuth (read_only) or Restricted Read-Only Key",
    minimumScopes: ["charges:read", "refunds:read", "disputes:read", "subscriptions:read"],
    allowedApiHosts: ["api.stripe.com"],
  },
  razorpay: {
    id: "razorpay",
    name: "Razorpay",
    regionFocus: "India (INR)",
    status: "ready_awaiting_credentials",
    authModel: "Partner OAuth / Read-Only Restricted Credentials (evaluated)",
    minimumScopes: ["payments:read", "refunds:read", "subscriptions:read"],
    allowedApiHosts: ["api.razorpay.com"],
  },
  paddle: {
    id: "paddle",
    name: "Paddle",
    regionFocus: "Global MoR",
    status: "planned_extension",
    authModel: "Read-Only API Key",
    minimumScopes: ["transaction:read", "subscription:read", "adjustment:read"],
    allowedApiHosts: ["api.paddle.com"],
  },
  lemonsqueezy: {
    id: "lemonsqueezy",
    name: "Lemon Squeezy",
    regionFocus: "Global Indie SaaS / Digital Products",
    status: "planned_extension",
    authModel: "Read-Only API Key",
    minimumScopes: ["orders:read", "subscriptions:read"],
    allowedApiHosts: ["api.lemonsqueezy.com"],
  },
};

export type VerificationBadgeType =
  | "identity_verified"
  | "ownership_verified"
  | "revenue_verified"
  | "traffic_verified";

export interface VerificationBadgeRecord {
  badgeType: VerificationBadgeType;
  method: string;
  scopeSummary: string;
  verifiedAt: string;
  expiresAt: string;
  verifiedItems: string[];
  notVerifiedItems: string[];
}

export function isBadgeFresh(badge: Pick<VerificationBadgeRecord, "expiresAt">): boolean {
  return new Date(badge.expiresAt).getTime() > Date.now();
}
