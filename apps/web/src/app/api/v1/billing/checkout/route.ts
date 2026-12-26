import { NextResponse, type NextRequest } from "next/server";
import { verifySameOrigin } from "@/lib/csrf";
import { checkRateLimit, hashRateLimitKey } from "@/lib/rate-limit";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: { code: "CSRF_REJECTED", message: "Cross-origin request blocked." } },
      { status: 403 },
    );
  }

  const session = await getAuthenticatedSession();
  if (!session) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
      { status: 401 },
    );
  }

  const rl = await checkRateLimit({
    key: `billing:co:${hashRateLimitKey(session.userId)}`,
    limit: 10,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: { code: rl.backend === "unavailable" ? "RATE_LIMIT_UNAVAILABLE" : "RATE_LIMITED" } },
      { status: rl.backend === "unavailable" ? 503 : 429 },
    );
  }

  // Free Beta active; provider checkout activates only when Stripe/Razorpay billing
  // credentials are configured in Staging/Production. Never collects raw card data.
  return NextResponse.json(
    {
      error: {
        code: "BILLING_NOT_ACTIVE_BETA",
        message:
          "Free Beta is active ($0). Hosted checkout via Stripe or Razorpay is awaiting Staging configuration.",
      },
    },
    { status: 503 },
  );
}
