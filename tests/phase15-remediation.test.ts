import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { verifySameOrigin } from "@/lib/csrf";
import {
  checkRateLimitCore,
  extractClientIp,
  getLocalBucketCount,
  hashRateLimitKey,
  resetLocalBucketsForTest,
} from "@/lib/rate-limit-core";

const MIGRATION_0005_PATH = path.resolve(
  __dirname,
  "../supabase/migrations/0005_security_remediation.sql",
);

const sql0005 = readFileSync(MIGRATION_0005_PATH, "utf8");

describe("Phase 15.2 — Migration 0005 Critical & High SQL fixes", () => {
  it("DB-01: locks data_room_documents scan_status, object_key, and metadata", () => {
    expect(sql0005).toContain("create or replace function public.protect_data_room_document_fields()");
    expect(sql0005).toContain("new.scan_status <> old.scan_status");
    expect(sql0005).toContain("new.object_key <> old.object_key");
    expect(sql0005).toContain("trg_protect_data_room_document_fields");
    expect(sql0005).toContain("object_key like ('quarantine/' || listing_id::text || '/%')");
  });

  it("DB-02: locks access_requests immutable fields and pins reviewed_by", () => {
    expect(sql0005).toContain("create or replace function public.protect_access_request_fields()");
    expect(sql0005).toContain("new.listing_id <> old.listing_id");
    expect(sql0005).toContain("new.buyer_id <> old.buyer_id");
    expect(sql0005).toContain("new.message is distinct from old.message");
    expect(sql0005).toContain("new.reviewed_by is distinct from auth.uid()");
    expect(sql0005).toContain("trg_protect_access_request_fields");
  });

  it("DB-03: tracks offers.created_by and blocks counteroffer self-acceptance", () => {
    expect(sql0005).toContain("add column if not exists created_by uuid");
    expect(sql0005).toContain("new.created_by <> old.created_by");
    expect(sql0005).toContain("and created_by = auth.uid()");
    expect(sql0005).toContain("if v_offer.created_by = v_uid then");
    expect(sql0005).toContain("You cannot accept your own offer or counteroffer");
  });

  it("DB-04: prevents reporters from reading listing_reports.admin_notes directly", () => {
    expect(sql0005).toContain(
      "revoke select (admin_notes, assigned_to) on public.listing_reports from anon;",
    );
    expect(sql0005).toContain(
      'drop policy if exists "listing_reports_read_own_or_mod" on public.listing_reports;',
    );
    expect(sql0005).toContain(
      'create policy "listing_reports_mod_read_only" on public.listing_reports',
    );
    expect(sql0005).toContain("reporter_safe_reports");
  });

  it("DB-05: restricts log_actor_audit_event with allowlist, role checks & 4KB cap", () => {
    expect(sql0005).toContain("pg_column_size(v_meta) > 4096");
    expect(sql0005).toContain("Disallowed audit action");
    expect(sql0005).toContain("Moderator or Admin MFA AAL2 required for audit action");
    expect(sql0005).toContain("Admin MFA AAL2 required for audit action");
  });

  it("DB-06: pins search_path = public across all helper and trigger functions", () => {
    const fns = [
      "set_updated_at",
      "current_aal_level",
      "is_service_role",
      "deny_mutation",
      "protect_profile_fields",
      "protect_listing_fields",
      "protect_deal_fields",
      "protect_data_room_document_fields",
      "protect_access_request_fields",
      "protect_offer_fields",
      "accept_offer_atomic",
      "log_actor_audit_event",
    ];
    for (const fn of fns) {
      const idx = sql0005.indexOf(`function public.${fn}(`);
      expect(idx, `Missing function ${fn}`).toBeGreaterThan(-1);
      const snippet = sql0005.slice(idx, idx + 220);
      expect(snippet, `${fn} missing search_path`).toContain("set search_path = public");
    }
  });
});

describe("Phase 15.2 — API-01 strict CSRF fail-closed checks & route hardening", () => {
  it("rejects missing Origin and Referer headers (fails closed)", () => {
    const req = new NextRequest("https://app.example.com/api/v1/documents/presign-upload", {
      method: "POST",
      headers: { host: "app.example.com" },
    });
    expect(verifySameOrigin(req)).toBe(false);
  });

  it("rejects mismatched Origin or Referer hosts", () => {
    const badOrigin = new NextRequest("https://app.example.com/api/v1/documents/presign-upload", {
      method: "POST",
      headers: { host: "app.example.com", origin: "https://evil.example.net" },
    });
    expect(verifySameOrigin(badOrigin)).toBe(false);

    const goodOrigin = new NextRequest("https://app.example.com/api/v1/documents/presign-upload", {
      method: "POST",
      headers: { host: "app.example.com", origin: "https://app.example.com" },
    });
    expect(verifySameOrigin(goodOrigin)).toBe(true);

    const goodReferer = new NextRequest("https://app.example.com/api/v1/documents/presign-upload", {
      method: "POST",
      headers: { host: "app.example.com", referer: "https://app.example.com/dashboard/seller" },
    });
    expect(verifySameOrigin(goodReferer)).toBe(true);
  });

  it("download-url route enforces CSRF, auth, rate limiting, and UUID validation", () => {
    const routeCode = readFileSync(
      path.resolve(
        __dirname,
        "../apps/web/src/app/api/v1/documents/[docId]/download-url/route.ts",
      ),
      "utf8",
    );
    expect(routeCode).toContain("verifySameOrigin(request)");
    expect(routeCode).toContain("getAuthenticatedSession()");
    expect(routeCode).toContain("checkRateLimit(");
    expect(routeCode).toContain("z.string().uuid()");
  });
});

describe("Phase 15.2 — API-02 & AUTH-02 rate limiting & IP hashing", () => {
  afterEach(() => {
    resetLocalBucketsForTest();
  });

  it("fails closed when Upstash is unavailable and failClosed is true", async () => {
    const result = await checkRateLimitCore({
      key: "test:auth:closed",
      limit: 5,
      windowSeconds: 60,
      failClosed: true,
    });
    expect(result.allowed).toBe(false);
    expect(result.backend).toBe("unavailable");
  });

  it("enforces limit and bounds in-memory fallback bucket count", async () => {
    for (let i = 0; i < 3; i++) {
      const ok = await checkRateLimitCore({
        key: "test:dev:key",
        limit: 3,
        windowSeconds: 60,
        failClosed: false,
      });
      expect(ok.allowed).toBe(true);
    }
    const blocked = await checkRateLimitCore({
      key: "test:dev:key",
      limit: 3,
      windowSeconds: 60,
      failClosed: false,
    });
    expect(blocked.allowed).toBe(false);

    // Ensure bounded eviction prevents unbounded memory growth
    for (let i = 0; i < 2050; i++) {
      await checkRateLimitCore({
        key: `spray:${i}`,
        limit: 10,
        windowSeconds: 60,
        failClosed: false,
      });
    }
    expect(getLocalBucketCount()).toBeLessThanOrEqual(2000);
  });

  it("prefers edge-verified IP headers and hashes identifiers with HMAC", () => {
    const spoofed = new Headers({
      "x-forwarded-for": "1.2.3.4, 203.0.113.9",
      "cf-connecting-ip": "198.51.100.42",
    });
    expect(extractClientIp(spoofed)).toBe("198.51.100.42");

    const xffOnly = new Headers({
      "x-forwarded-for": "spoofed.ip, 203.0.113.7",
    });
    expect(extractClientIp(xffOnly)).toBe("203.0.113.7");

    const hashed = hashRateLimitKey("198.51.100.42");
    expect(hashed).not.toContain("198.51.100.42");
    expect(hashed).toMatch(/^[a-f0-9]{32}$/);
  });
});

describe("Phase 15.2 — FE-01 CSP nonce dynamic rendering", () => {
  it("reads x-nonce dynamically in root layout without weakening script-src", () => {
    const layoutCode = readFileSync(
      path.resolve(__dirname, "../apps/web/src/app/layout.tsx"),
      "utf8",
    );
    const middlewareCode = readFileSync(
      path.resolve(__dirname, "../apps/web/src/lib/supabase/middleware.ts"),
      "utf8",
    );
    expect(layoutCode).toContain('export const dynamic = "force-dynamic";');
    expect(layoutCode).toContain('hdrs.get("x-nonce")');
    expect(middlewareCode).toContain("'strict-dynamic'");
    expect(middlewareCode).toContain("'nonce-${nonce}'");
  });
});
