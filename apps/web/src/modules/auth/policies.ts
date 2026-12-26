import type { AppRole } from "@bm/shared";

export type AssuranceLevel = "aal1" | "aal2";

export interface AuthenticatedSession {
  userId: string;
  email: string | null;
  roles: AppRole[];
  aal: AssuranceLevel;
  displayName: string;
}

/**
 * Maps raw Supabase / auth errors into safe, user-facing messages
 * that do not reveal whether an email address is registered.
 */
export function toSafeAuthErrorMessage(
  context: "login" | "register" | "reset",
): string {
  switch (context) {
    case "login":
      return "Invalid email or password. Please try again.";
    case "register":
      return "Unable to create your account right now. Please check your details and try again.";
    case "reset":
      return "If an account exists for that email, a password reset link has been sent.";
  }
}

export function hasRequiredRole(
  userRoles: readonly AppRole[],
  required: AppRole | readonly AppRole[],
): boolean {
  const needed = Array.isArray(required) ? required : [required];
  return needed.some((role) => userRoles.includes(role));
}

export function canPerformAdminAction(
  session: Pick<AuthenticatedSession, "roles" | "aal">,
): boolean {
  return session.roles.includes("admin") && session.aal === "aal2";
}

export function canPerformModeratorAction(
  session: Pick<AuthenticatedSession, "roles" | "aal">,
): boolean {
  return (
    (session.roles.includes("admin") || session.roles.includes("moderator")) &&
    session.aal === "aal2"
  );
}

export function canPerformSensitiveFinancialAction(
  session: Pick<AuthenticatedSession, "aal">,
): boolean {
  return session.aal === "aal2";
}
