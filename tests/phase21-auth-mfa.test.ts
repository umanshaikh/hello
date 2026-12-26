import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mfaCodeSchema, mfaEnrollSchema, mfaFactorIdSchema } from "@bm/shared";
import {
  canPerformAdminAction,
  canPerformModeratorAction,
  canPerformSensitiveFinancialAction,
  canRemoveMfaFactor,
  isValidQrCodeDataUrl,
  requiresMfaChallenge,
  sanitizeRedirectPath,
  toSafeAuthErrorMessage,
} from "@/modules/auth/policies";

const readSrc = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../apps/web/src", rel), "utf8");

describe("Phase 21 — Redirect, QR code, and MFA input validation", () => {
  it("blocks open-redirect payloads via sanitizeRedirectPath()", () => {
    expect(sanitizeRedirectPath("/dashboard/buyer")).toBe("/dashboard/buyer");
    expect(sanitizeRedirectPath("/admin/users?tab=active")).toBe("/admin/users?tab=active");
    expect(sanitizeRedirectPath("//evil.com")).toBe("/dashboard/seller");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/dashboard/seller");
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/dashboard/seller");
    expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/dashboard/seller");
    expect(sanitizeRedirectPath("/ok\r\nSet-Cookie: evil=1")).toBe("/dashboard/seller");
    expect(sanitizeRedirectPath(null, "/login")).toBe("/login");
  });

  it("allows only safe image data URLs for TOTP QR codes", () => {
    expect(isValidQrCodeDataUrl("data:image/svg+xml;utf8,<svg/>")).toBe(true);
    expect(isValidQrCodeDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(true);
    expect(isValidQrCodeDataUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isValidQrCodeDataUrl("javascript:alert(1)")).toBe(false);
    expect(isValidQrCodeDataUrl("https://evil.com/qr.png")).toBe(false);
    expect(isValidQrCodeDataUrl("<svg onload=alert(1)>")).toBe(false);
  });

  it("validates 6-digit TOTP codes, friendly names, and factor UUIDs", () => {
    expect(mfaCodeSchema.safeParse("123456").success).toBe(true);
    expect(mfaCodeSchema.safeParse("000000").success).toBe(true);
    expect(mfaCodeSchema.safeParse("12345").success).toBe(false);
    expect(mfaCodeSchema.safeParse("1234567").success).toBe(false);
    expect(mfaCodeSchema.safeParse("12ab56").success).toBe(false);
    expect(mfaCodeSchema.safeParse("123 456").success).toBe(false);

    expect(mfaEnrollSchema.safeParse({ friendlyName: "Primary Phone 1" }).success).toBe(true);
    expect(mfaEnrollSchema.safeParse({ friendlyName: "<script>" }).success).toBe(false);
    expect(mfaEnrollSchema.safeParse({ friendlyName: "A" }).success).toBe(false);

    expect(mfaFactorIdSchema.safeParse("11111111-1111-4111-8111-111111111111").success).toBe(true);
    expect(mfaFactorIdSchema.safeParse("not-a-uuid").success).toBe(false);
  });
});

describe("Phase 21 — AAL1 vs AAL2, account status, and MFA downgrade protection", () => {
  it("enforces MFA AAL2 and active account status on privileged operations", () => {
    // Active AAL2 succeeds
    expect(canPerformAdminAction({ roles: ["admin"], aal: "aal2", accountStatus: "active" })).toBe(true);
    expect(canPerformModeratorAction({ roles: ["moderator"], aal: "aal2", accountStatus: "active" })).toBe(true);
    expect(canPerformSensitiveFinancialAction({ aal: "aal2", accountStatus: "active" })).toBe(true);

    // AAL1 always denied
    expect(canPerformAdminAction({ roles: ["admin"], aal: "aal1", accountStatus: "active" })).toBe(false);
    expect(canPerformModeratorAction({ roles: ["moderator"], aal: "aal1", accountStatus: "active" })).toBe(false);
    expect(canPerformSensitiveFinancialAction({ aal: "aal1", accountStatus: "active" })).toBe(false);

    // Suspended / restricted / deleted accounts denied even with admin + AAL2
    for (const status of ["restricted", "suspended", "deleted"] as const) {
      expect(canPerformAdminAction({ roles: ["admin"], aal: "aal2", accountStatus: status })).toBe(false);
      expect(canPerformModeratorAction({ roles: ["admin"], aal: "aal2", accountStatus: status })).toBe(false);
      expect(canPerformSensitiveFinancialAction({ aal: "aal2", accountStatus: status })).toBe(false);
    }

    // Privilege escalation: moderator cannot perform admin action; buyer cannot perform mod action
    expect(canPerformAdminAction({ roles: ["moderator"], aal: "aal2", accountStatus: "active" })).toBe(false);
    expect(canPerformModeratorAction({ roles: ["buyer", "seller"], aal: "aal2", accountStatus: "active" })).toBe(false);
  });

  it("identifies when a session requires an MFA challenge step", () => {
    expect(requiresMfaChallenge("aal1", "aal2")).toBe(true);
    expect(requiresMfaChallenge("aal2", "aal2")).toBe(false);
    expect(requiresMfaChallenge("aal1", "aal1")).toBe(false);
  });

  it("blocks insecure MFA factor removal (AAL1 or last factor on privileged role)", () => {
    // Verified factor cannot be removed from AAL1
    expect(
      canRemoveMfaFactor({
        roles: ["buyer"],
        aal: "aal1",
        verifiedFactorCount: 1,
        targetIsVerified: true,
      }).allowed,
    ).toBe(false);

    // Admin/Moderator cannot remove their ONLY verified factor even at AAL2
    expect(
      canRemoveMfaFactor({
        roles: ["admin"],
        aal: "aal2",
        verifiedFactorCount: 1,
        targetIsVerified: true,
      }).allowed,
    ).toBe(false);
    expect(
      canRemoveMfaFactor({
        roles: ["moderator"],
        aal: "aal2",
        verifiedFactorCount: 1,
        targetIsVerified: true,
      }).allowed,
    ).toBe(false);

    // Admin with 2 verified factors at AAL2 CAN remove one (keeping backup!)
    expect(
      canRemoveMfaFactor({
        roles: ["admin"],
        aal: "aal2",
        verifiedFactorCount: 2,
        targetIsVerified: true,
      }).allowed,
    ).toBe(true);

    // Regular buyer at AAL2 CAN remove their sole verified factor
    expect(
      canRemoveMfaFactor({
        roles: ["buyer"],
        aal: "aal2",
        verifiedFactorCount: 1,
        targetIsVerified: true,
      }).allowed,
    ).toBe(true);
  });

  it("returns non-leaking safe MFA error messages", () => {
    expect(toSafeAuthErrorMessage("mfa_verify")).not.toMatch(/totp_secret|sql|supabase|token/i);
    expect(toSafeAuthErrorMessage("mfa_enroll")).not.toMatch(/totp_secret|sql|supabase|token/i);
    expect(toSafeAuthErrorMessage("mfa_unenroll")).not.toMatch(/totp_secret|sql|supabase|token/i);
  });
});

describe("Phase 21 — Source-level auth & MFA security invariants", () => {
  it("loads roles strictly from public.user_roles and never user_metadata", () => {
    const authz = readSrc("modules/auth/authorization.ts");
    expect(authz).toContain('supabase.auth.getUser()');
    expect(authz).toContain('supabase.from("user_roles").select("role")');
    expect(authz).toContain('.select("display_name, status")');
    expect(authz).not.toContain("user_metadata");
    expect(authz).not.toContain("raw_user_meta_data");
    expect(authz).not.toContain("getSession()");
  });

  it("protects /mfa-challenge and auth pages with private, no-store headers", () => {
    const mw = readSrc("lib/supabase/middleware.ts");
    expect(mw).toContain('"/mfa-challenge"');
    expect(mw).toContain('"/login"');
    expect(mw).toContain('"/register"');
    expect(mw).toContain('"private, no-store, max-age=0"');
  });

  it("routes MFA-enabled password logins to /mfa-challenge and revokes other sessions on password reset", () => {
    const actions = readSrc("modules/auth/actions.ts");
    expect(actions).toContain("requiresMfaChallenge(currentLevel, nextLevel)");
    expect(actions).toContain("/mfa-challenge?next=");
    expect(actions).toContain('signOut({ scope: "others" })');
    expect(actions).toContain('rl.backend === "unavailable"');
    expect(actions).toContain("auth:reset-confirm:");
  });

  it("never uses dangerouslySetInnerHTML for QR codes and refreshes session after unenroll", () => {
    const ui = readSrc("components/auth/mfa-manager.tsx");
    const mfaActions = readSrc("modules/auth/mfa-actions.ts");
    expect(ui).not.toContain("dangerouslySetInnerHTML");
    expect(mfaActions).toContain("isValidQrCodeDataUrl");
    expect(mfaActions).toContain("refreshSession()");
    expect(mfaActions).toContain("canRemoveMfaFactor");
    expect(mfaActions).toContain("mfa:verify:");
  });
});
