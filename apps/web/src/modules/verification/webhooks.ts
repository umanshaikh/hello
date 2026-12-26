import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies Stripe webhook signatures (`Stripe-Signature: t=...,v1=...`)
 * using constant-time HMAC-SHA256 comparison and a replay tolerance window.
 */
export function verifyStripeWebhookSignature(options: {
  rawBody: string;
  signatureHeader: string | null;
  webhookSecret: string;
  toleranceSeconds?: number;
}): boolean {
  const { rawBody, signatureHeader, webhookSecret, toleranceSeconds = 300 } = options;
  if (!signatureHeader || !webhookSecret) return false;

  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => {
      const [k, v] = kv.trim().split("=");
      return [k ?? "", v ?? ""];
    }),
  );

  const timestamp = Number(parts.t);
  const sigHex = parts.v1;
  if (!Number.isFinite(timestamp) || !sigHex) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
  if (age > toleranceSeconds) return false;

  const expectedHex = createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = Buffer.from(sigHex, "hex");
  if (expectedBuf.length !== actualBuf.length) return false;

  return timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies Razorpay webhook signatures (`X-Razorpay-Signature`)
 * using constant-time HMAC-SHA256 comparison.
 */
export function verifyRazorpayWebhookSignature(options: {
  rawBody: string;
  signatureHeader: string | null;
  webhookSecret: string;
}): boolean {
  const { rawBody, signatureHeader, webhookSecret } = options;
  if (!signatureHeader || !webhookSecret) return false;

  const expectedHex = createHmac("sha256", webhookSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = Buffer.from(signatureHeader.trim(), "hex");
  if (expectedBuf.length !== actualBuf.length) return false;

  return timingSafeEqual(expectedBuf, actualBuf);
}
