import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifySameOrigin } from "@/lib/csrf";
import { checkRateLimit, hashRateLimitKey } from "@/lib/rate-limit";
import { getAuthenticatedSession } from "@/modules/auth/authorization";
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  MAX_DOCUMENT_SIZE_BYTES,
  buildQuarantineObjectKey,
} from "@/modules/data-room/storage";

const presignSchema = z.object({
  listingId: z.string().uuid(),
  filename: z.string().trim().min(1).max(255),
  mimeType: z.string().trim(),
  sizeBytes: z.number().int().positive().max(MAX_DOCUMENT_SIZE_BYTES),
});

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: { code: "CSRF_REJECTED" } }, { status: 403 });
  }

  const session = await getAuthenticatedSession();
  if (!session) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
  }

  const rl = await checkRateLimit({
    key: `doc:up:${hashRateLimitKey(session.userId)}`,
    limit: 20,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: { code: rl.backend === "unavailable" ? "RATE_LIMIT_UNAVAILABLE" : "RATE_LIMITED" } },
      { status: rl.backend === "unavailable" ? 503 : 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = presignSchema.safeParse(body);
  if (!parsed.success || !ALLOWED_DOCUMENT_MIME_TYPES.has(parsed.data.mimeType)) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_FILE_METADATA",
          message: "Unsupported file type or file exceeds 25 MB limit.",
        },
      },
      { status: 400 },
    );
  }

  const r2Configured = Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_PRIVATE_BUCKET,
  );

  if (!r2Configured) {
    return NextResponse.json(
      {
        error: {
          code: "R2_NOT_CONFIGURED",
          message: "Cloudflare R2 private bucket and ClamAV worker are awaiting Staging configuration.",
        },
        plannedQuarantineKey: buildQuarantineObjectKey(parsed.data.listingId),
      },
      { status: 503 },
    );
  }

  return NextResponse.json(
    { error: { code: "SIGNING_BOUNDARY", message: "Presigned R2 PUT signing requires AWS SDK S3 client configured in Staging." } },
    { status: 503 },
  );
}
