export const APP_ROLES = ["buyer", "seller", "moderator", "admin"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const ASSET_CATEGORIES = [
  "saas",
  "ai_tool",
  "micro_saas",
  "website",
  "mobile_app",
  "ecommerce",
  "digital_product",
] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  saas: "SaaS",
  ai_tool: "AI Tools",
  micro_saas: "Micro-SaaS",
  website: "Websites",
  mobile_app: "Mobile Apps",
  ecommerce: "E-commerce",
  digital_product: "Digital Products",
};

export const CATEGORY_SLUGS: Record<string, AssetCategory> = {
  saas: "saas",
  "ai-tools": "ai_tool",
  "micro-saas": "micro_saas",
  websites: "website",
  "mobile-apps": "mobile_app",
  ecommerce: "ecommerce",
  "digital-products": "digital_product",
};

export const VERIFICATION_TIERS = [
  "unverified",
  "self_reported",
  "document_verified",
  "provider_verified",
] as const;
export type VerificationTier = (typeof VERIFICATION_TIERS)[number];

export const VERIFICATION_LABELS: Record<VerificationTier, string> = {
  unverified: "Not yet verified",
  self_reported: "Seller reported",
  document_verified: "Document verified",
  provider_verified: "Platform verified",
};

export const LISTING_STATUSES = [
  "draft",
  "pending_review",
  "changes_requested",
  "published",
  "under_offer",
  "sold",
  "paused",
  "rejected",
  "archived",
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const OFFER_STATUSES = [
  "submitted",
  "countered",
  "accepted",
  "declined",
  "withdrawn",
  "expired",
] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const CURRENCY_CODES = ["USD", "EUR", "GBP", "INR", "CAD", "AUD"] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];

export const REVENUE_PROVIDERS = [
  "stripe",
  "manual",
  "razorpay",
  "lemonsqueezy",
  "paddle",
  "shopify",
  "revenuecat",
] as const;
export type RevenueProvider = (typeof REVENUE_PROVIDERS)[number];

export const DEAL_STAGES = [
  "loi_signed",
  "due_diligence",
  "asset_transfer",
  "completed",
  "cancelled",
  "disputed",
] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const DEAL_STAGE_LABELS: Record<DealStage, string> = {
  loi_signed: "LOI / Accepted Offer",
  due_diligence: "Due Diligence",
  asset_transfer: "Asset Transfer",
  completed: "Completed",
  cancelled: "Cancelled",
  disputed: "Disputed",
};

export const VERIFICATION_TYPES = [
  "ownership",
  "revenue_provider",
  "document_review",
  "identity",
] as const;
export type VerificationType = (typeof VERIFICATION_TYPES)[number];

export const VERIFICATION_TYPE_LABELS: Record<VerificationType, string> = {
  ownership: "Domain / Asset Ownership",
  revenue_provider: "Revenue Provider (Stripe / API)",
  document_review: "Manual Document Review",
  identity: "Founder Identity",
};

/**
 * Current mutual NDA template identifier & SHA-256 hash placeholder.
 * Replace text and recompute hash after formal legal counsel review.
 */
export const CURRENT_NDA_VERSION = "mutual-nda-beta-v1.0";
export const CURRENT_NDA_TEXT =
  "MUTUAL NON-DISCLOSURE AGREEMENT (FREE BETA TEMPLATE — PENDING LEGAL REVIEW). By accepting, the buyer agrees to keep all confidential business names, URLs, financial documents, metrics, and technical details strictly confidential and use them solely to evaluate a potential acquisition. Do not redistribute or solicit customers or staff. No escrow or legal representation is provided by the platform.";
export const CURRENT_NDA_DOCUMENT_HASH =
  "a7f4c9d2e8b10f6a3c5d7e9f1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c";

/**
 * Maximum listings allowed in side-by-side buyer comparison.
 */
export const MAX_COMPARE_LISTINGS = 4;

/**
 * Operations that strictly require MFA (AAL2) per approved security policy.
 */
export const SENSITIVE_FINANCIAL_ACTIONS = [
  "revenue_connection.create",
  "revenue_connection.delete",
  "offer.submit",
  "offer.counter",
  "offer.accept",
  "data_room.approve_financial_access",
] as const;
