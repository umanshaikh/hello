import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  counterOfferSchema,
  listingWizardSchema,
  ndaAcceptanceSchema,
  sendMessageSchema,
} from "@bm/shared";
import {
  canSellerTransitionListing,
  canTransitionDealStage,
  normalizeCompareIds,
} from "@/modules/deals/transitions";

describe("listing & deal state machine guardrails", () => {
  it("prevents sellers from self-publishing or tampering with terminal listing states", () => {
    expect(canSellerTransitionListing("draft", "pending_review")).toBe(true);
    expect(canSellerTransitionListing("published", "paused")).toBe(true);
    expect(canSellerTransitionListing("draft", "published")).toBe(false);
    expect(canSellerTransitionListing("pending_review", "published")).toBe(false);
    expect(canSellerTransitionListing("sold", "draft")).toBe(false);
    expect(canSellerTransitionListing("archived", "published")).toBe(false);
  });

  it("enforces valid forward acquisition stage transitions", () => {
    expect(canTransitionDealStage("loi_signed", "due_diligence")).toBe(true);
    expect(canTransitionDealStage("due_diligence", "asset_transfer")).toBe(true);
    expect(canTransitionDealStage("asset_transfer", "completed")).toBe(true);
    expect(canTransitionDealStage("loi_signed", "completed")).toBe(false);
    expect(canTransitionDealStage("completed", "due_diligence")).toBe(false);
    expect(canTransitionDealStage("cancelled", "loi_signed")).toBe(false);
  });

  it("caps and deduplicates business comparison IDs at 4 listings", () => {
    expect(normalizeCompareIds("a,b,a,c,d,e,f")).toEqual(["a", "b", "c", "d"]);
    expect(normalizeCompareIds(undefined)).toEqual([]);
  });
});

describe("Phase 6 & 7 Zod validation", () => {
  it("validates 8-step wizard inputs and rejects unsafe values", () => {
    const valid = listingWizardSchema.safeParse({
      title: "Profitable Developer Analytics SaaS",
      tagline: "Self-serve metrics platform for lean software teams.",
      description:
        "Growing recurring software product with low churn, organic SEO traffic, and automated billing workflows.",
      category: "saas",
      askingPriceMinor: 25000000,
      businessAgeMonths: 24,
      weeklyHours: 8,
      verificationPlan: "revenue_provider",
      intent: "submit_review",
    });
    expect(valid.success).toBe(true);

    const invalidHours = listingWizardSchema.safeParse({
      title: "Valid SaaS Headline",
      tagline: "Valid short summary here.",
      description:
        "Growing recurring software product with low churn, organic SEO traffic, and automated billing workflows.",
      category: "saas",
      askingPriceMinor: 25000000,
      businessAgeMonths: 24,
      weeklyHours: 200,
    });
    expect(invalidHours.success).toBe(false);
  });

  it("requires explicit NDA acceptance, valid counteroffer, and bounded messages", () => {
    expect(
      ndaAcceptanceSchema.safeParse({
        listingId: "00000000-0000-4000-8000-000000000101",
        accepted: false,
      }).success,
    ).toBe(false);

    expect(
      counterOfferSchema.safeParse({
        parentOfferId: "00000000-0000-4000-8000-000000000101",
        amountMinor: 0,
        structure: "all_cash",
        termsSummary: "Short terms summary text",
      }).success,
    ).toBe(false);

    expect(
      sendMessageSchema.safeParse({
        conversationId: "00000000-0000-4000-8000-000000000101",
        body: "   ",
      }).success,
    ).toBe(false);
  });
});

describe("migration 0003 RLS & security invariants", () => {
  it("protects new buyer tables, offers, deals, conversations, and NDAs", () => {
    const sqlPath = path.resolve(
      __dirname,
      "../supabase/migrations/0003_buyer_features_and_security_fixes.sql",
    );
    const sql = readFileSync(sqlPath, "utf8");

    expect(sql).toContain("alter table public.saved_listings enable row level security;");
    expect(sql).toContain("alter table public.recently_viewed_listings enable row level security;");
    expect(sql).toContain("public.accept_offer_atomic");
    expect(sql).toContain("public.current_aal_level() <> 'aal2'");
    expect(sql).toContain("trg_protect_offer_fields");
    expect(sql).toContain("trg_protect_deal_fields");
    expect(sql).toContain("l.seller_id = seller_id");
    expect(sql).toContain("offers_buyer_insert_mfa");
    expect(sql).toContain("l.currency_code = currency_code");
    expect(sql).toContain("public.log_actor_audit_event");
  });
});
