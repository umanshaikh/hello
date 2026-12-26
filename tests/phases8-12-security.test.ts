import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { canPerformModeratorAction } from "@/modules/auth/policies";
import {
  buildQuarantineObjectKey,
  canDownloadDocument,
  validateFileMagicBytes,
} from "@/modules/data-room/storage";
import {
  calculateSuccessFeeMinor,
  hasEntitlement,
} from "@/modules/monetization/plans";
import { computeRevenueMetrics } from "@/modules/verification/metrics";
import {
  verifyRazorpayWebhookSignature,
  verifyStripeWebhookSignature,
} from "@/modules/verification/webhooks";

describe("Phase 8 — admin/moderator MFA policies", () => {
  it("requires AAL2 MFA for both moderators and admins", () => {
    expect(canPerformModeratorAction({ roles: ["moderator"], aal: "aal1" })).toBe(false);
    expect(canPerformModeratorAction({ roles: ["moderator"], aal: "aal2" })).toBe(true);
    expect(canPerformModeratorAction({ roles: ["admin"], aal: "aal2" })).toBe(true);
    expect(canPerformModeratorAction({ roles: ["seller", "buyer"], aal: "aal2" })).toBe(false);
  });
});

describe("Phase 9 — revenue trust engine & webhooks", () => {
  it("never fabricates MRR from lifetime or non-recurring sales", () => {
    const metrics = computeRevenueMetrics([
      {
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        currencyCode: "USD",
        activeRecurringMrrMinor: null,
        activeSubscribers: null,
        grossSalesMinor: 1200000,
        refundsMinor: 150000,
        disputesMinor: 20000,
        topCustomerRevenueMinor: 500000,
      },
    ]);
    expect(metrics.mrrMinor).toBeNull();
    expect(metrics.arrMinor).toBeNull();
    expect(metrics.netRevenueMinor).toBe(1030000);
    expect(metrics.anomalyFlags).toContain("high_refund_rate_gte_10pct");
    expect(metrics.anomalyFlags).toContain("elevated_dispute_rate_gte_1pct");
    expect(metrics.anomalyFlags).toContain("high_single_customer_concentration");
  });

  it("verifies Stripe & Razorpay HMAC signatures and rejects tampering/replay", () => {
    const secret = "whsec_unit_test_secret";
    const body = '{"id":"evt_123"}';
    const ts = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");

    expect(
      verifyStripeWebhookSignature({
        rawBody: body,
        signatureHeader: `t=${ts},v1=${sig}`,
        webhookSecret: secret,
      }),
    ).toBe(true);
    expect(
      verifyStripeWebhookSignature({
        rawBody: body + " ",
        signatureHeader: `t=${ts},v1=${sig}`,
        webhookSecret: secret,
      }),
    ).toBe(false);
    expect(
      verifyStripeWebhookSignature({
        rawBody: body,
        signatureHeader: `t=${ts - 999},v1=${sig}`,
        webhookSecret: secret,
      }),
    ).toBe(false);

    const rzpSig = createHmac("sha256", secret).update(body).digest("hex");
    expect(
      verifyRazorpayWebhookSignature({
        rawBody: body,
        signatureHeader: rzpSig,
        webhookSecret: secret,
      }),
    ).toBe(true);
    expect(
      verifyRazorpayWebhookSignature({
        rawBody: body,
        signatureHeader: "0000",
        webhookSecret: secret,
      }),
    ).toBe(false);
  });
});

describe("Phase 11 — monetization entitlements & commission cap", () => {
  it("enforces configurable entitlements and caps commissions at 20%", () => {
    expect(hasEntitlement("free", "create_listing", 2)).toBe(true);
    expect(hasEntitlement("free", "create_listing", 3)).toBe(false);
    expect(calculateSuccessFeeMinor({ dealValueMinor: 10000000, rateBps: 0 })).toBe(0);
    expect(calculateSuccessFeeMinor({ dealValueMinor: 10000000, rateBps: 500 })).toBe(500000);
    expect(calculateSuccessFeeMinor({ dealValueMinor: 10000000, rateBps: 5000 })).toBe(2000000);
  });
});

describe("Phase 12 — private R2 storage & ClamAV gates", () => {
  it("generates unguessable quarantine keys without user filenames", () => {
    const key = buildQuarantineObjectKey("listing-123");
    expect(key.startsWith("quarantine/listing-123/")).toBe(true);
    expect(key).not.toContain("..");
  });

  it("blocks disguised HTML uploaded as CSV or fake PDF headers", () => {
    const fakePdf = new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c]);
    const realPdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
    const htmlAsCsv = new TextEncoder().encode("<script>alert(1)</script>");

    expect(validateFileMagicBytes("application/pdf", fakePdf)).toBe(false);
    expect(validateFileMagicBytes("application/pdf", realPdf)).toBe(true);
    expect(validateFileMagicBytes("text/csv", htmlAsCsv)).toBe(false);
  });

  it("denies document download unless ClamAV scan status is clean and NDA approved", () => {
    expect(
      canDownloadDocument({
        scanStatus: "quarantined",
        deletedAt: null,
        isOwner: true,
        hasApprovedNda: true,
        accessLevel: "approved_nda",
      }),
    ).toBe(false);
    expect(
      canDownloadDocument({
        scanStatus: "clean",
        deletedAt: null,
        isOwner: false,
        hasApprovedNda: false,
        accessLevel: "approved_nda",
      }),
    ).toBe(false);
    expect(
      canDownloadDocument({
        scanStatus: "clean",
        deletedAt: null,
        isOwner: false,
        hasApprovedNda: true,
        accessLevel: "approved_nda",
      }),
    ).toBe(true);
  });
});

describe("migration 0004 RLS invariants", () => {
  it("enables RLS on every new Phase 8–12 table and enforces estimate-only AI", () => {
    const sqlPath = path.resolve(
      __dirname,
      "../supabase/migrations/0004_admin_trust_ai_monetization_dealroom.sql",
    );
    const sql = readFileSync(sqlPath, "utf8");
    for (const table of [
      "listing_reports",
      "verification_badges",
      "ai_valuations",
      "subscription_plans",
      "featured_placements",
      "billing_transactions",
      "commission_records",
      "deal_milestones",
      "document_access_logs",
    ]) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
    }
    expect(sql).toContain("is_estimate_only boolean not null default true check (is_estimate_only = true)");
    expect(sql).toContain("trg_document_access_logs_immutable");
  });
});
