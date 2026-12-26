"use server";

import { revalidatePath } from "next/cache";
import {
  CURRENT_NDA_DOCUMENT_HASH,
  CURRENT_NDA_VERSION,
  accessRequestSchema,
  createOfferSchema,
  majorToMinor,
  ndaAcceptanceSchema,
  sendMessageSchema,
  startConversationSchema,
  updateDealStageSchema,
  type DealStage,
} from "@bm/shared";
import { checkRateLimit } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  canPerformSensitiveFinancialAction,
  getAuthenticatedSession,
} from "@/modules/auth/authorization";
import { canTransitionDealStage } from "@/modules/deals/transitions";

export interface BuyerActionState {
  status: "idle" | "success" | "error";
  message?: string;
}

export async function toggleSavedListingAction(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const listingId = String(formData.get("listingId") ?? "").trim();
  const mode = formData.get("mode") === "remove" ? "remove" : "save";

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session || !listingId) {
    return { status: "error", message: "Sign in to save businesses to your watchlist." };
  }

  if (mode === "remove") {
    await supabase
      .from("saved_listings")
      .delete()
      .eq("user_id", session.userId)
      .eq("listing_id", listingId);
    revalidatePath("/dashboard/buyer");
    revalidatePath("/dashboard/buyer/saved");
    return { status: "success", message: "Removed from saved businesses." };
  }

  const { error } = await supabase.from("saved_listings").upsert(
    { user_id: session.userId, listing_id: listingId },
    { onConflict: "user_id,listing_id" },
  );

  if (error) {
    return { status: "error", message: "Could not save this listing right now." };
  }

  revalidatePath("/dashboard/buyer");
  revalidatePath("/dashboard/buyer/saved");
  return { status: "success", message: "Saved to your watchlist." };
}

export async function submitAccessRequestAction(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const parsed = accessRequestSchema.safeParse({
    listingId: formData.get("listingId"),
    message: String(formData.get("message") ?? "").trim() || undefined,
  });

  if (!parsed.success) {
    return { status: "error", message: "Invalid access request details." };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in to request confidential information." };
  }

  const rl = await checkRateLimit({
    key: `buyer:access_req:${session.userId}`,
    limit: 20,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return { status: "error", message: "Too many access requests. Please wait a moment." };
  }

  const { error } = await supabase.from("access_requests").insert({
    listing_id: parsed.data.listingId,
    buyer_id: session.userId,
    message: parsed.data.message ?? null,
    status: "pending",
  });

  if (error) {
    return { status: "error", message: "Could not submit request (it may already exist or belong to you)." };
  }

  revalidatePath("/dashboard/buyer");
  return { status: "success", message: "Confidential access request sent to the seller." };
}

export async function acceptNdaAction(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const parsed = ndaAcceptanceSchema.safeParse({
    listingId: formData.get("listingId"),
    accepted: formData.get("accepted") === "on",
  });

  if (!parsed.success) {
    return { status: "error", message: "You must check the box to accept the mutual NDA." };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in to accept the NDA." };
  }

  const { error } = await supabase.from("nda_acceptances").insert({
    listing_id: parsed.data.listingId,
    buyer_id: session.userId,
    nda_version: CURRENT_NDA_VERSION,
    nda_document_hash: CURRENT_NDA_DOCUMENT_HASH,
  });

  if (error) {
    return { status: "error", message: "NDA could not be recorded (it may already be accepted)." };
  }

  await supabase.rpc("log_actor_audit_event", {
    p_action: "nda.accepted",
    p_resource_type: "listings",
    p_resource_id: parsed.data.listingId,
    p_metadata: { nda_version: CURRENT_NDA_VERSION },
  });

  revalidatePath("/dashboard/buyer");
  revalidatePath("/dashboard/buyer/acquisitions");
  return { status: "success", message: `NDA (${CURRENT_NDA_VERSION}) accepted and logged.` };
}

export async function startConversationAction(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const parsed = startConversationSchema.safeParse({
    listingId: formData.get("listingId"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    return { status: "error", message: "Write a short message (at least 5 characters)." };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in to message the seller." };
  }

  const { data: listing } = await supabase
    .from("listings")
    .select("id, seller_id")
    .eq("id", parsed.data.listingId)
    .eq("status", "published")
    .maybeSingle();

  if (!listing || listing.seller_id === session.userId) {
    return { status: "error", message: "Listing unavailable for inquiry." };
  }

  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .eq("listing_id", listing.id)
    .eq("buyer_id", session.userId)
    .maybeSingle();

  let conversationId = existing?.id;
  if (!conversationId) {
    const { data: created, error: convErr } = await supabase
      .from("conversations")
      .insert({
        listing_id: listing.id,
        buyer_id: session.userId,
        seller_id: listing.seller_id,
        status: "open",
        last_message_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (convErr || !created) {
      return { status: "error", message: "Could not start conversation." };
    }
    conversationId = created.id;
  }

  const { error: msgErr } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    sender_id: session.userId,
    body: parsed.data.body,
  });

  if (msgErr) {
    return { status: "error", message: "Could not send message." };
  }

  revalidatePath("/dashboard/buyer/messages");
  return { status: "success", message: "Message sent securely." };
}

export async function sendMessageAction(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const parsed = sendMessageSchema.safeParse({
    conversationId: formData.get("conversationId"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    return { status: "error", message: "Enter a message (max 4000 characters)." };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in to send messages." };
  }

  const rl = await checkRateLimit({
    key: `msg:send:${session.userId}`,
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return { status: "error", message: "Slow down — message rate limit reached." };
  }

  // Defense in depth: verify participant status server-side as well as via RLS
  const { data: conv } = await supabase
    .from("conversations")
    .select("id, status, buyer_id, seller_id")
    .eq("id", parsed.data.conversationId)
    .maybeSingle();

  if (
    !conv ||
    conv.status !== "open" ||
    (conv.buyer_id !== session.userId && conv.seller_id !== session.userId)
  ) {
    return { status: "error", message: "Conversation unavailable or unauthorized." };
  }

  const { error } = await supabase.from("messages").insert({
    conversation_id: conv.id,
    sender_id: session.userId,
    body: parsed.data.body,
  });

  if (error) {
    return { status: "error", message: "Message could not be sent." };
  }

  revalidatePath("/dashboard/buyer/messages");
  return { status: "success", message: "Message sent." };
}

export async function submitPurchaseOfferAction(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const amountDollars = Number(formData.get("amountDollars") ?? 0);
  const parsed = createOfferSchema.safeParse({
    listingId: formData.get("listingId"),
    amountMinor: Number.isFinite(amountDollars) ? majorToMinor(amountDollars) : 0,
    currencyCode: formData.get("currencyCode") || "USD",
    structure: formData.get("structure") || "all_cash",
    termsSummary: formData.get("termsSummary"),
  });

  if (!parsed.success) {
    return { status: "error", message: "Review your offer amount, structure, and terms." };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in to submit a formal purchase offer." };
  }

  if (!canPerformSensitiveFinancialAction(session)) {
    return {
      status: "error",
      message: "Step-up MFA (AAL2) is required before submitting a formal purchase offer.",
    };
  }

  const { data: listing } = await supabase
    .from("listings")
    .select("id, seller_id, currency_code")
    .eq("id", parsed.data.listingId)
    .eq("status", "published")
    .maybeSingle();

  if (!listing || listing.seller_id === session.userId) {
    return { status: "error", message: "Cannot submit an offer on this listing." };
  }

  const { error } = await supabase.from("offers").insert({
    listing_id: listing.id,
    buyer_id: session.userId,
    seller_id: listing.seller_id,
    created_by: session.userId,
    amount_minor: parsed.data.amountMinor,
    currency_code: listing.currency_code, // Pin currency to listing currency to prevent manipulation
    structure: parsed.data.structure,
    terms_summary: parsed.data.termsSummary,
    status: "submitted",
  });

  if (error) {
    return {
      status: "error",
      message:
        "Offer submission requires the server-side service role policy or configured Supabase connection.",
    };
  }

  revalidatePath("/dashboard/buyer/offers");
  revalidatePath("/dashboard/seller/offers");
  return { status: "success", message: "Purchase offer submitted securely." };
}

export async function withdrawOfferAction(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const offerId = String(formData.get("offerId") ?? "").trim();
  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session || !offerId) {
    return { status: "error", message: "Sign in to withdraw offers." };
  }

  const { error } = await supabase
    .from("offers")
    .update({ status: "withdrawn" })
    .eq("id", offerId)
    .eq("buyer_id", session.userId)
    .in("status", ["submitted", "countered"]);

  if (error) {
    return { status: "error", message: "Could not withdraw offer." };
  }

  revalidatePath("/dashboard/buyer/offers");
  return { status: "success", message: "Offer withdrawn." };
}

export async function updateDealStageAction(
  _prev: BuyerActionState,
  formData: FormData,
): Promise<BuyerActionState> {
  const parsed = updateDealStageSchema.safeParse({
    dealId: formData.get("dealId"),
    stage: formData.get("stage"),
  });

  if (!parsed.success) {
    return { status: "error", message: "Invalid deal stage." };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in to update acquisition stage." };
  }

  const { data: deal } = await supabase
    .from("deals")
    .select("id, stage, buyer_id, seller_id")
    .eq("id", parsed.data.dealId)
    .maybeSingle();

  if (
    !deal ||
    (deal.buyer_id !== session.userId && deal.seller_id !== session.userId)
  ) {
    return { status: "error", message: "Deal not found or unauthorized." };
  }

  if (!canTransitionDealStage(deal.stage as DealStage, parsed.data.stage)) {
    return {
      status: "error",
      message: `Cannot move deal from "${deal.stage}" to "${parsed.data.stage}".`,
    };
  }

  const { error } = await supabase
    .from("deals")
    .update({
      stage: parsed.data.stage,
      closed_at:
        parsed.data.stage === "completed" || parsed.data.stage === "cancelled"
          ? new Date().toISOString()
          : null,
    })
    .eq("id", deal.id);

  if (error) {
    return { status: "error", message: "Unable to update acquisition stage." };
  }

  revalidatePath("/dashboard/buyer/acquisitions");
  return { status: "success", message: `Stage updated to ${parsed.data.stage}.` };
}
