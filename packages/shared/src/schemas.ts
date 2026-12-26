import { z } from "zod";
import {
  ASSET_CATEGORIES,
  CURRENCY_CODES,
  DEAL_STAGES,
  MAX_COMPARE_LISTINGS,
  OFFER_STATUSES,
  VERIFICATION_TIERS,
  VERIFICATION_TYPES,
} from "./constants";

export const safeUrlSchema = z
  .string()
  .trim()
  .url("Enter a valid URL starting with https://")
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    "Only http/https URLs are allowed",
  );

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(254),
  password: z.string().min(1, "Password is required").max(128),
});

export const registerSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, "Display name must be at least 2 characters")
      .max(80),
    email: z.string().trim().email("Enter a valid email address").max(254),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters")
      .max(128)
      .regex(/[A-Z]/, "Include at least one uppercase letter")
      .regex(/[a-z]/, "Include at least one lowercase letter")
      .regex(/[0-9]/, "Include at least one number"),
    accountIntent: z.enum(["buyer", "seller", "both"]).default("both"),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: "You must accept the terms to continue" }),
    }),
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(254),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(10, "Password must be at least 10 characters")
      .max(128)
      .regex(/[A-Z]/, "Include at least one uppercase letter")
      .regex(/[a-z]/, "Include at least one lowercase letter")
      .regex(/[0-9]/, "Include at least one number"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  bio: z.string().trim().max(500).optional(),
  countryCode: z
    .string()
    .trim()
    .length(2, "Use a 2-letter ISO country code")
    .toUpperCase()
    .optional(),
});

export const mfaCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app");

export const mfaEnrollSchema = z.object({
  friendlyName: z
    .string()
    .trim()
    .min(2, "Device label must be at least 2 characters")
    .max(50, "Device label must be 50 characters or fewer")
    .regex(/^[a-zA-Z0-9 ._-]+$/, "Use letters, numbers, spaces, dots, hyphens, or underscores")
    .default("Authenticator App"),
});

export const mfaFactorIdSchema = z.string().trim().uuid("Invalid MFA factor ID");

export const createListingSchema = z.object({
  title: z.string().trim().min(5, "Headline must be at least 5 characters").max(120),
  tagline: z
    .string()
    .trim()
    .min(10, "Short summary must be at least 10 characters")
    .max(200),
  description: z
    .string()
    .trim()
    .min(40, "Description must be at least 40 characters")
    .max(5000),
  category: z.enum(ASSET_CATEGORIES),
  isConfidential: z.boolean().default(true),
  ndaRequired: z.boolean().default(true),
  currencyCode: z.enum(CURRENCY_CODES).default("USD"),
  askingPriceMinor: z
    .number()
    .int("Asking price must be a whole minor-unit integer")
    .positive("Asking price must be greater than zero")
    .max(100_000_000_000),
  mrrMinor: z.number().int().nonnegative().max(10_000_000_000).optional(),
  monthlyProfitMinor: z.number().int().max(10_000_000_000).optional(),
  businessAgeMonths: z.number().int().nonnegative().max(600),
  businessNamePrivate: z.string().trim().max(120).optional(),
  websiteUrlPrivate: safeUrlSchema.optional().or(z.literal("")),
  sellerReasonPrivate: z.string().trim().max(1500).optional(),
});

export const marketplaceFilterSchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(ASSET_CATEGORIES).optional(),
  verification: z.enum(VERIFICATION_TIERS).optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  minMrr: z.coerce.number().int().nonnegative().optional(),
  minProfit: z.coerce.number().int().nonnegative().optional(),
  sort: z
    .enum(["featured", "newest", "price_asc", "price_desc", "mrr_desc"])
    .default("featured"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(9),
});

export const createOfferSchema = z.object({
  listingId: z.string().uuid(),
  amountMinor: z.number().int().positive().max(100_000_000_000),
  currencyCode: z.enum(CURRENCY_CODES).default("USD"),
  structure: z.enum(["all_cash", "seller_financing", "earnout", "mixed"]),
  termsSummary: z.string().trim().min(10).max(2000),
  status: z.enum(OFFER_STATUSES).optional(),
});

export const listingWizardSchema = createListingSchema.extend({
  listingId: z.string().uuid().optional(),
  growthRateBps: z.number().int().min(-10000).max(50000).optional(),
  grossMarginBps: z.number().int().min(-10000).max(10000).optional(),
  churnRateBps: z.number().int().min(0).max(10000).optional(),
  activeCustomers: z.number().int().nonnegative().max(100_000_000).optional(),
  monthlyVisitors: z.number().int().nonnegative().max(1_000_000_000).optional(),
  weeklyHours: z.number().int().min(0).max(168).optional(),
  techStack: z.string().trim().max(400).optional(),
  acquisitionChannels: z.string().trim().max(400).optional(),
  legalEntityPrivate: z.string().trim().max(160).optional(),
  transferAssetsPrivate: z.string().trim().max(2000).optional(),
  verificationPlan: z
    .enum(["self_reported", "revenue_provider", "document_review"])
    .default("self_reported"),
  intent: z.enum(["save_draft", "submit_review"]).default("save_draft"),
});

export const counterOfferSchema = z.object({
  parentOfferId: z.string().uuid(),
  amountMinor: z.number().int().positive().max(100_000_000_000),
  structure: z.enum(["all_cash", "seller_financing", "earnout", "mixed"]),
  termsSummary: z.string().trim().min(10, "Provide clear terms (min 10 chars)").max(2000),
});

export const verificationRequestSchema = z.object({
  listingId: z.string().uuid(),
  verificationType: z.enum(VERIFICATION_TYPES),
  provider: z.enum(["stripe", "manual", "razorpay"]).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const accessRequestSchema = z.object({
  listingId: z.string().uuid(),
  message: z.string().trim().max(1000).optional(),
});

export const reviewAccessRequestSchema = z.object({
  requestId: z.string().uuid(),
  decision: z.enum(["approved", "rejected", "revoked"]),
});

export const ndaAcceptanceSchema = z.object({
  listingId: z.string().uuid(),
  accepted: z.literal(true, {
    errorMap: () => ({ message: "You must accept the NDA to continue" }),
  }),
});

export const sendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  body: z.string().trim().min(1, "Message cannot be empty").max(4000),
});

export const startConversationSchema = z.object({
  listingId: z.string().uuid(),
  body: z.string().trim().min(5, "Write a brief intro (min 5 chars)").max(4000),
});

export const compareListingsSchema = z
  .array(z.string().min(1))
  .max(MAX_COMPARE_LISTINGS, `Compare up to ${MAX_COMPARE_LISTINGS} listings`);

export const updateDealStageSchema = z.object({
  dealId: z.string().uuid(),
  stage: z.enum(DEAL_STAGES),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateListingInput = z.infer<typeof createListingSchema>;
export type ListingWizardInput = z.infer<typeof listingWizardSchema>;
export type MarketplaceFilterInput = z.infer<typeof marketplaceFilterSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type CreateOfferInput = z.infer<typeof createOfferSchema>;
export type CounterOfferInput = z.infer<typeof counterOfferSchema>;
