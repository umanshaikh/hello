import type { NextRequest } from "next/server";

/**
 * Strict same-origin CSRF check for cookie-authenticated API mutations (API-01).
 * Fails CLOSED when both Origin and Referer headers are missing or malformed.
 */
export function verifySameOrigin(request: NextRequest): boolean {
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ??
    request.headers.get("host")?.trim();
  if (!host) return false;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }

  // Fail closed when neither Origin nor Referer is present
  return false;
}
