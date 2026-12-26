import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    status: "ready",
    checks: {
      supabaseConfigured: isSupabaseConfigured(),
      redisConfigured: Boolean(
        process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
      ),
      r2Configured: Boolean(
        process.env.R2_ACCOUNT_ID && process.env.R2_PRIVATE_BUCKET,
      ),
      stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      razorpayWebhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
      aiServiceConfigured: Boolean(process.env.AI_SERVICE_BASE_URL),
    },
  });
}
