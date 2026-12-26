import { NextResponse, type NextRequest } from "next/server";
import { verifyStripeWebhookSignature } from "@/modules/verification/webhooks";

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json(
      {
        error: {
          code: "PROVIDER_NOT_CONFIGURED",
          message: "Stripe webhook integration is awaiting Staging configuration.",
        },
      },
      { status: 503 },
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (
    !verifyStripeWebhookSignature({
      rawBody,
      signatureHeader: signature,
      webhookSecret,
    })
  ) {
    return NextResponse.json(
      { error: { code: "INVALID_SIGNATURE", message: "Webhook signature rejected." } },
      { status: 400 },
    );
  }

  // Event ID persistence in `webhook_events` + idempotent sync runs once Staging
  // Supabase service-role credentials are supplied.
  return NextResponse.json({ received: true, status: "verified_awaiting_db_sync" });
}
