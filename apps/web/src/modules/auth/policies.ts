import type { AppRole } from "@bm/shared";

export type AssuranceLevel = "aal1" | "aal2";
export type AccountStatus = "active" | "restricted" | "suspended" | "deleted";

export interface AuthenticatedSession {
  userId: string;
  email: string | null;
  roles: AppRole[];
  aal: AssuranceLevel;
  nextAal?: AssuranceLevel;
  accountStatus?: AccountStatus;
  displayName: string;
}

/**
 * Prevents open redirects across login, OAuth callback, and MFA challenge flows.
 * Allows strictly single-slash relative paths with no backslashes or control chars.
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = "/dashboard/seller",
): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\r\n\t\0]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Allows rendering Supabase TOTP QR codes strictly inside <img> tags as data URLs.
 * Rejects javascript:, http(s):, and arbitrary markup.
 */
export function isValidQrCodeDataUrl(url: string | null | undefined): boolean {
  if (typeof url !== "string") return false;
  return (
    url.startsWith("data:image/svg+xml;utf8,") ||
    url.startsWith("data:image/svg+xml;base64,") ||
    url.startsWith("data:image/png;base64,")
  );
}

/**
 * Maps raw Supabase / auth errors into safe, user-facing messages
 * that do not reveal whether an email address is registered or leak internals.
 */
export function toSafeAuthErrorMessage(
  context: "login" | "register" | "reset" | "mfa_verify" | "mfa_enroll" | "mfa_unenroll",
): string {
  switch (context) {
    case "login":
      return "Invalid email or password. Please try again.";
    case "register":
      return "Unable to create your account right now. Please check your details and try again.";
    case "reset":
      return "If an account exists for that email, a password reset link has been sent.";
    case "mfa_verify":
      return "Invalid or expired verification code. Please check your authenticator app and try again.";
    case "mfa_enroll":
      return "Unable to start MFA enrollment right now. Please try again.";
    case "mfa_unenroll":
      return "Unable to remove this authenticator factor. Ensure your session is verified with MFA (AAL2).";
  }
}

export function isActiveAccount(
  session: Pick<AuthenticatedSession, "accountStatus">,
): boolean {
  return session.accountStatus === undefined || session.accountStatus === "active";
}

export function hasRequiredRole(
  userRoles: readonly AppRole[],
  required: AppRole | readonly AppRole[],
): boolean {
  const needed = Array.isArray(required) ? required : [required];
  return needed.some((role) => userRoles.includes(role));
}

export function requiresMfaChallenge(
  currentLevel: AssuranceLevel,
  nextLevel?: AssuranceLevel | null,
): boolean {
  return currentLevel !== "aal2" && nextLevel === "aal2";
}

export function isPrivilegedRole(userRoles: readonly AppRole[]): boolean {
  return userRoles.includes("admin") || userRoles.includes("moderator");
}

export function canRemoveMfaFactor(params: {
  roles: readonly AppRole[];
  aal: AssuranceLevel;
  verifiedFactorCount: number;
  targetIsVerified: boolean;
}): { allowed: boolean; reason?: string } {
  if (params.targetIsVerified && params.aal !== "aal2") {
    return {
      allowed: false,
      reason: "Complete an MFA challenge (AAL2) before removing a verified authenticator.",
    };
  }
  if (
    params.targetIsVerified &&
    isPrivilegedRole(params.roles) &&
    params.verifiedFactorCount <= 1
  ) {
    return {
      allowed: false,
      reason:
        "Administrators and moderators must keep at least one verified MFA factor enrolled. Enroll a backup authenticator first before removing this one.",
    };
  }
  return { allowed: true };
}

export function canPerformAdminAction(
  session: Pick<AuthenticatedSession, "roles" | "aal" | "accountStatus">,
): boolean {
  return (
    isActiveAccount(session) &&
    session.roles.includes("admin") &&
    session.aal === "aal2"
  );
}

export function canPerformModeratorAction(
  session: Pick<AuthenticatedSession, "roles" | "aal" | "accountStatus">,
): boolean {
  return (
    isActiveAccount(session) &&
    (session.roles.includes("admin") || session.roles.includes("moderator")) &&
    session.aal === "aal2"
  );
}

export function canPerformSensitiveFinancialAction(
  session: Pick<AuthenticatedSession, "aal" | "accountStatus">,
): boolean {
  return isActiveAccount(session) && session.aal === "aal2";
}
