import { NextResponse, type NextRequest } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/modules/verification/webhooks";

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json(
      {
        error: {
          code: "PROVIDER_NOT_CONFIGURED",
          message: "Razorpay webhook integration is awaiting Staging configuration.",
        },
      },
      { status: 503 },
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (
    !verifyRazorpayWebhookSignature({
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

  return NextResponse.json({ received: true, status: "verified_awaiting_db_sync" });
}
