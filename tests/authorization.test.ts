import { describe, expect, it } from "vitest";
import {
  canPerformAdminAction,
  canPerformSensitiveFinancialAction,
  hasRequiredRole,
  toSafeAuthErrorMessage,
} from "@/modules/auth/policies";

describe("authorization & MFA guardrails", () => {
  it("supports multi-role buyer/seller checks", () => {
    expect(hasRequiredRole(["buyer", "seller"], "seller")).toBe(true);
    expect(hasRequiredRole(["buyer"], "seller")).toBe(false);
    expect(hasRequiredRole(["buyer", "moderator"], ["admin", "moderator"])).toBe(
      true,
    );
  });

  it("requires BOTH admin role and MFA AAL2 for admin actions", () => {
    expect(canPerformAdminAction({ roles: ["admin"], aal: "aal1" })).toBe(false);
    expect(canPerformAdminAction({ roles: ["seller"], aal: "aal2" })).toBe(false);
    expect(canPerformAdminAction({ roles: ["admin"], aal: "aal2" })).toBe(true);
  });

  it("requires MFA AAL2 for sensitive financial operations", () => {
    expect(canPerformSensitiveFinancialAction({ aal: "aal1" })).toBe(false);
    expect(canPerformSensitiveFinancialAction({ aal: "aal2" })).toBe(true);
  });

  it("returns non-leaking auth error messages", () => {
    expect(toSafeAuthErrorMessage("login")).not.toMatch(/not found|no user/i);
    expect(toSafeAuthErrorMessage("reset")).toMatch(/if an account exists/i);
  });
});
