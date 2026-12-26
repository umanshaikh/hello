import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifySameOrigin } from "@/lib/csrf";
import { checkRateLimit, hashRateLimitKey } from "@/lib/rate-limit";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

const docIdSchema = z.string().uuid();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ docId: string }> },
) {
  // 1. Strict CSRF check (API-01)
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: { code: "CSRF_REJECTED", message: "Cross-origin or missing origin rejected." } },
      { status: 403 },
    );
  }

  // 2. Server-side auth verification
  const session = await getAuthenticatedSession();
  if (!session) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
  }

  // 3. Distributed rate limiting (fail closed in production)
  const rl = await checkRateLimit({
    key: `doc:dl:${hashRateLimitKey(session.userId)}`,
    limit: 20,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: {
          code: rl.backend === "unavailable" ? "RATE_LIMIT_UNAVAILABLE" : "RATE_LIMITED",
          message:
            rl.backend === "unavailable"
              ? "Service temporarily unavailable."
              : "Too many download requests. Please wait a minute.",
        },
      },
      { status: rl.backend === "unavailable" ? 503 : 429 },
    );
  }

  // 4. Validate UUID parameter (prevents injection/malformed queries)
  const { docId } = await context.params;
  if (!docIdSchema.safeParse(docId).success) {
    return NextResponse.json(
      { error: { code: "INVALID_DOCUMENT_ID", message: "Document ID must be a valid UUID." } },
      { status: 400 },
    );
  }

  // Always check RLS ownership / approved NDA + clean ClamAV status + log to
  // `document_access_logs` before issuing a 60–120s presigned GET URL.
  return NextResponse.json(
    {
      error: {
        code: "R2_NOT_CONFIGURED",
        message: `Document download (${docId.slice(0, 8)}…) is awaiting Staging Cloudflare R2 & ClamAV configuration.`,
      },
    },
    { status: 503 },
  );
}
