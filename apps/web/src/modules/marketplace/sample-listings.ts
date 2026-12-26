import type {
  AssetCategory,
  CurrencyCode,
  VerificationTier,
} from "@bm/shared";

export interface PublicMarketplaceListing {
  id: string;
  slug: string;
  title: string;
  category: AssetCategory;
  tagline: string;
  description: string;
  isConfidential: boolean;
  askingPriceMinor: number;
  currencyCode: CurrencyCode;
  mrrMinor: number | null;
  monthlyProfitMinor: number | null;
  businessAgeMonths: number;
  growthRateBps: number | null;
  /**
   * STRICT TRUST RULE:
   * Sample/demo records must ALWAYS carry `isSample: true` and must never
   * present themselves as live platform-verified financial records.
   */
  verificationTier: VerificationTier;
  isSample: boolean;
  isFeatured: boolean;
  publishedAt: string;
  highlights: string[];
}

export const SAMPLE_MARKETPLACE_LISTINGS: PublicMarketplaceListing[] = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    slug: "sample-b2b-invoice-automation-saas",
    title: "Confidential B2B Invoice Automation SaaS",
    category: "saas",
    tagline:
      "Recurring billing and dunning workflow tool serving small finance teams across North America and Europe.",
    description:
      "Illustrative sample listing showing how a recurring B2B SaaS business appears on the marketplace. Confidential brand details stay hidden behind NDA approval in production.",
    isConfidential: true,
    askingPriceMinor: 42000000,
    currencyCode: "USD",
    mrrMinor: 1180000,
    monthlyProfitMinor: 910000,
    businessAgeMonths: 34,
    growthRateBps: 1420,
    verificationTier: "self_reported",
    isSample: true,
    isFeatured: true,
    publishedAt: "2026-12-18T10:00:00Z",
    highlights: ["Low maintenance", "B2B annual plans", "Organic SEO signups"],
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    slug: "sample-ai-meeting-notes-assistant",
    title: "Anonymous AI Meeting Summary Tool",
    category: "ai_tool",
    tagline:
      "Browser-based transcription and structured action-item assistant built for remote engineering teams.",
    description:
      "Illustrative sample AI tool listing. Actual production listings display provider-synced revenue metrics only after read-only API connection succeeds.",
    isConfidential: true,
    askingPriceMinor: 26500000,
    currencyCode: "USD",
    mrrMinor: 840000,
    monthlyProfitMinor: 520000,
    businessAgeMonths: 19,
    growthRateBps: 2350,
    verificationTier: "unverified",
    isSample: true,
    isFeatured: true,
    publishedAt: "2026-12-17T09:00:00Z",
    highlights: ["High growth", "Usage-based tier", "Zero paid ads"],
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    slug: "sample-developer-uptime-micro-saas",
    title: "Micro-SaaS Status Page & Uptime Monitor",
    category: "micro_saas",
    tagline:
      "Lightweight status page builder loved by indie founders and small DevOps teams.",
    description:
      "Illustrative sample micro-SaaS listing demonstrating anonymous public metrics, profit disclosure, and transparent verification status labels.",
    isConfidential: true,
    askingPriceMinor: 11500000,
    currencyCode: "USD",
    mrrMinor: 320000,
    monthlyProfitMinor: 275000,
    businessAgeMonths: 28,
    growthRateBps: 840,
    verificationTier: "self_reported",
    isSample: true,
    isFeatured: true,
    publishedAt: "2026-12-16T12:00:00Z",
    highlights: ["86% margin", "Solo founder operated", "Self-serve onboarding"],
  },
  {
    id: "00000000-0000-4000-8000-000000000104",
    slug: "sample-habit-tracker-ios-app",
    title: "Confidential Productivity & Habit iOS App",
    category: "mobile_app",
    tagline:
      "Subscription-based daily planner with strong App Store search rankings and clean retention.",
    description:
      "Illustrative sample mobile application listing showcasing subscription metrics and optional profit disclosure.",
    isConfidential: true,
    askingPriceMinor: 18500000,
    currencyCode: "USD",
    mrrMinor: 610000,
    monthlyProfitMinor: 470000,
    businessAgeMonths: 25,
    growthRateBps: 1120,
    verificationTier: "unverified",
    isSample: true,
    isFeatured: false,
    publishedAt: "2026-12-15T15:00:00Z",
    highlights: ["4.8★ App Store rating", "Annual renewals", "Global audience"],
  },
  {
    id: "00000000-0000-4000-8000-000000000105",
    slug: "sample-minimalist-desk-accessories-store",
    title: "Anonymous Ergonomic Desk Accessories Store",
    category: "ecommerce",
    tagline:
      "Curated DTC workspace brand with repeat corporate buyers and reliable fulfillment partners.",
    description:
      "Illustrative sample e-commerce listing. In production, Shopify/Stripe connectors can substantiate sales data with read-only permissions.",
    isConfidential: true,
    askingPriceMinor: 31000000,
    currencyCode: "USD",
    mrrMinor: 1950000,
    monthlyProfitMinor: 580000,
    businessAgeMonths: 42,
    growthRateBps: 630,
    verificationTier: "self_reported",
    isSample: true,
    isFeatured: false,
    publishedAt: "2026-12-14T08:00:00Z",
    highlights: ["Established brand", "32% repeat buyers", "3PL fulfillment"],
  },
  {
    id: "00000000-0000-4000-8000-000000000106",
    slug: "sample-cloud-cost-comparison-website",
    title: "Confidential Cloud Pricing Directory Website",
    category: "website",
    tagline:
      "High-intent organic traffic resource monetized via B2B sponsorships and affiliate partnerships.",
    description:
      "Illustrative sample content/directory website listing demonstrating transparent revenue status labeling.",
    isConfidential: true,
    askingPriceMinor: 9200000,
    currencyCode: "USD",
    mrrMinor: 290000,
    monthlyProfitMinor: 260000,
    businessAgeMonths: 31,
    growthRateBps: 510,
    verificationTier: "unverified",
    isSample: true,
    isFeatured: false,
    publishedAt: "2026-12-13T11:30:00Z",
    highlights: ["85k monthly visits", "Evergreen SEO", "Sponsor waiting list"],
  },
  {
    id: "00000000-0000-4000-8000-000000000107",
    slug: "sample-figma-saas-ui-kit",
    title: "Anonymous Enterprise Figma UI Kit Library",
    category: "digital_product",
    tagline:
      "Design system and component kit downloaded by product teams and agencies worldwide.",
    description:
      "Illustrative sample digital product listing. Digital downloads require zero inventory and low ongoing support.",
    isConfidential: true,
    askingPriceMinor: 6400000,
    currencyCode: "USD",
    mrrMinor: 210000,
    monthlyProfitMinor: 195000,
    businessAgeMonths: 22,
    growthRateBps: 940,
    verificationTier: "self_reported",
    isSample: true,
    isFeatured: false,
    publishedAt: "2026-12-12T16:00:00Z",
    highlights: ["93% net margin", "Newsletter audience", "Team licenses"],
  },
  {
    id: "00000000-0000-4000-8000-000000000108",
    slug: "sample-shopify-returns-analytics-saas",
    title: "Confidential E-commerce Returns Analytics SaaS",
    category: "saas",
    tagline:
      "Cohort-level refund insights helping online stores spot sizing and supplier quality issues early.",
    description:
      "Illustrative sample SaaS listing for demonstration. Never treated as real verified financial data.",
    isConfidential: true,
    askingPriceMinor: 54000000,
    currencyCode: "USD",
    mrrMinor: 1520000,
    monthlyProfitMinor: 1140000,
    businessAgeMonths: 38,
    growthRateBps: 1680,
    verificationTier: "self_reported",
    isSample: true,
    isFeatured: false,
    publishedAt: "2026-12-11T14:00:00Z",
    highlights: ["Low churn", "Sticky integrations", "Clear expansion path"],
  },
  {
    id: "00000000-0000-4000-8000-000000000109",
    slug: "sample-ai-support-triage-copilot",
    title: "Anonymous AI Support Ticket Triage Tool",
    category: "ai_tool",
    tagline:
      "Automates ticket tagging, urgency detection, and draft replies for lean customer support teams.",
    description:
      "Illustrative sample AI tool listing for exploring category filtering and search behavior.",
    isConfidential: true,
    askingPriceMinor: 37500000,
    currencyCode: "USD",
    mrrMinor: 1050000,
    monthlyProfitMinor: 710000,
    businessAgeMonths: 15,
    growthRateBps: 3120,
    verificationTier: "unverified",
    isSample: true,
    isFeatured: false,
    publishedAt: "2026-12-10T10:00:00Z",
    highlights: ["Fast adoption", "Multi-helpdesk API", "B2B seat pricing"],
  },
  {
    id: "00000000-0000-4000-8000-000000000110",
    slug: "sample-indian-d2c-coffee-subscription",
    title: "Confidential Specialty Coffee Subscription Store",
    category: "ecommerce",
    tagline:
      "Recurring single-origin roast subscription serving metropolitan customers across India.",
    description:
      "Illustrative sample listing representing emerging-market e-commerce businesses (INR currency support; Razorpay evaluation underway).",
    isConfidential: true,
    askingPriceMinor: 450000000,
    currencyCode: "INR",
    mrrMinor: 14500000,
    monthlyProfitMinor: 3900000,
    businessAgeMonths: 27,
    growthRateBps: 1840,
    verificationTier: "unverified",
    isSample: true,
    isFeatured: false,
    publishedAt: "2026-12-09T09:00:00Z",
    highlights: ["Multi-currency ready", "Direct farm roasters", "Strong retention"],
  },
];
