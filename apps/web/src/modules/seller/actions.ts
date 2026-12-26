"use server";

import { revalidatePath } from "next/cache";
import {
  counterOfferSchema,
  createListingSchema,
  listingWizardSchema,
  majorToMinor,
  reviewAccessRequestSchema,
  verificationRequestSchema,
  type ListingStatus,
} from "@bm/shared";
import { checkRateLimit } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  canPerformSensitiveFinancialAction,
  getAuthenticatedSession,
} from "@/modules/auth/authorization";
import { canSellerTransitionListing } from "@/modules/deals/transitions";

export interface SellerActionState {
  status: "idle" | "success" | "error";
  message?: string;
  listingId?: string;
  fieldErrors?: Record<string, string>;
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base || "business"}-${suffix}`;
}

function parseOptionalMinor(raw: FormDataEntryValue | null): number | undefined {
  const str = String(raw ?? "").trim();
  if (str === "") return undefined;
  const num = Number(str);
  if (!Number.isFinite(num)) return undefined;
  return majorToMinor(num);
}

function parseOptionalInt(raw: FormDataEntryValue | null): number | undefined {
  const str = String(raw ?? "").trim();
  if (str === "") return undefined;
  const num = Number(str);
  if (!Number.isFinite(num)) return undefined;
  return Math.round(num);
}

function parsePercentToBps(raw: FormDataEntryValue | null): number | undefined {
  const str = String(raw ?? "").trim();
  if (str === "") return undefined;
  const num = Number(str);
  if (!Number.isFinite(num)) return undefined;
  return Math.round(num * 100);
}

function collectFieldErrors(
  issues: Array<{ path: (string | number)[]; message: string }>,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    fieldErrors[String(issue.path[0] ?? "form")] = issue.message;
  }
  return fieldErrors;
}

/**
 * Full 8-step wizard save / edit / submit-for-review server action.
 * Enforces ownership, seller role, strict separation of confidential fields,
 * and prevents sellers from altering verification_tier or featured flags.
 */
export async function saveListingWizardAction(
  _prevState: SellerActionState,
  formData: FormData,
): Promise<SellerActionState> {
  const existingId = String(formData.get("listingId") ?? "").trim() || undefined;
  const askingDollars = Number(formData.get("askingPriceDollars") ?? 0);
  const intent =
    formData.get("intent") === "submit_review" ? "submit_review" : "save_draft";

  const parsed = listingWizardSchema.safeParse({
    listingId: existingId,
    title: formData.get("title"),
    tagline: formData.get("tagline"),
    description: formData.get("description"),
    category: formData.get("category"),
    isConfidential: formData.get("isConfidential") === "on",
    ndaRequired: formData.get("ndaRequired") === "on",
    currencyCode: formData.get("currencyCode") || "USD",
    askingPriceMinor: Number.isFinite(askingDollars)
      ? majorToMinor(askingDollars)
      : 0,
    mrrMinor: parseOptionalMinor(formData.get("mrrDollars")),
    monthlyProfitMinor: parseOptionalMinor(formData.get("monthlyProfitDollars")),
    businessAgeMonths: Number(formData.get("businessAgeMonths") ?? 0),
    growthRateBps: parsePercentToBps(formData.get("growthPercent")),
    grossMarginBps: parsePercentToBps(formData.get("grossMarginPercent")),
    churnRateBps: parsePercentToBps(formData.get("churnPercent")),
    activeCustomers: parseOptionalInt(formData.get("activeCustomers")),
    monthlyVisitors: parseOptionalInt(formData.get("monthlyVisitors")),
    weeklyHours: parseOptionalInt(formData.get("weeklyHours")),
    techStack: String(formData.get("techStack") ?? "").trim() || undefined,
    acquisitionChannels:
      String(formData.get("acquisitionChannels") ?? "").trim() || undefined,
    businessNamePrivate:
      String(formData.get("businessNamePrivate") ?? "").trim() || undefined,
    websiteUrlPrivate: String(formData.get("websiteUrlPrivate") ?? "").trim(),
    legalEntityPrivate:
      String(formData.get("legalEntityPrivate") ?? "").trim() || undefined,
    transferAssetsPrivate:
      String(formData.get("transferAssetsPrivate") ?? "").trim() || undefined,
    sellerReasonPrivate:
      String(formData.get("sellerReasonPrivate") ?? "").trim() || undefined,
    verificationPlan: String(formData.get("verificationPlan") ?? "self_reported"),
    intent,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields before saving.",
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return {
      status: "error",
      message:
        "Supabase authentication is required to save listings. Configure credentials in apps/web/.env.local and sign in first.",
    };
  }

  if (!session.roles.includes("seller")) {
    return {
      status: "error",
      message: "Your account does not currently have seller permissions.",
    };
  }

  const rl = await checkRateLimit({
    key: `seller:listing_save:${session.userId}`,
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return {
      status: "error",
      message: "Too many save requests. Please pause briefly and try again.",
    };
  }

  const data = parsed.data;
  let targetId = data.listingId;

  if (targetId) {
    // Explicit ownership verification before updating
    const { data: current, error: fetchErr } = await supabase
      .from("listings")
      .select("id, seller_id, status")
      .eq("id", targetId)
      .eq("seller_id", session.userId)
      .is("deleted_at", null)
      .maybeSingle();

    if (fetchErr || !current) {
      return {
        status: "error",
        message: "Listing not found or you do not have permission to edit it.",
      };
    }

    const currentStatus = current.status as ListingStatus;
    let nextStatus = currentStatus;
    if (data.intent === "submit_review" && currentStatus !== "pending_review") {
      if (!canSellerTransitionListing(currentStatus, "pending_review")) {
        return {
          status: "error",
          message: `Cannot submit a listing currently in "${currentStatus}" status for review.`,
        };
      }
      nextStatus = "pending_review";
    }

    const { error: updateErr } = await supabase
      .from("listings")
      .update({
        category: data.category,
        title: data.title,
        tagline: data.tagline,
        description: data.description,
        is_confidential: data.isConfidential,
        nda_required: data.ndaRequired,
        asking_price_minor: data.askingPriceMinor,
        currency_code: data.currencyCode,
        mrr_minor: data.mrrMinor ?? null,
        monthly_profit_minor: data.monthlyProfitMinor ?? null,
        business_age_months: data.businessAgeMonths,
        growth_rate_bps: data.growthRateBps ?? null,
        status: nextStatus,
      })
      .eq("id", targetId)
      .eq("seller_id", session.userId);

    if (updateErr) {
      return {
        status: "error",
        message: "Unable to update listing right now. Please try again.",
      };
    }
  } else {
    const slug = slugifyTitle(data.title);
    const { data: created, error: createErr } = await supabase
      .from("listings")
      .insert({
        slug,
        seller_id: session.userId,
        category: data.category,
        title: data.title,
        tagline: data.tagline,
        description: data.description,
        is_confidential: data.isConfidential,
        nda_required: data.ndaRequired,
        asking_price_minor: data.askingPriceMinor,
        currency_code: data.currencyCode,
        mrr_minor: data.mrrMinor ?? null,
        monthly_profit_minor: data.monthlyProfitMinor ?? null,
        business_age_months: data.businessAgeMonths,
        growth_rate_bps: data.growthRateBps ?? null,
        status: "draft",
        verification_tier: "unverified",
        is_featured: false,
      })
      .select("id")
      .single();

    if (createErr || !created) {
      return {
        status: "error",
        message: "Unable to create listing draft. Please check your seller role.",
      };
    }
    targetId = created.id;

    // Submit immediately if requested (enforces draft -> pending_review transition)
    if (data.intent === "submit_review") {
      await supabase
        .from("listings")
        .update({ status: "pending_review" })
        .eq("id", targetId)
        .eq("seller_id", session.userId);
    }
  }

  // Upsert confidential fields into strictly separated table
  await supabase.from("listing_private_details").upsert(
    {
      listing_id: targetId,
      business_name: data.businessNamePrivate ?? null,
      website_url: data.websiteUrlPrivate || null,
      legal_entity: data.legalEntityPrivate ?? null,
      transfer_assets_summary: data.transferAssetsPrivate ?? null,
      seller_reason: data.sellerReasonPrivate ?? null,
    },
    { onConflict: "listing_id" },
  );

  // Upsert structured category/operations attributes
  await supabase.from("listing_attributes").upsert(
    {
      listing_id: targetId,
      schema_version: 1,
      attributes: {
        tech_stack: data.techStack ?? null,
        acquisition_channels: data.acquisitionChannels ?? null,
        weekly_hours: data.weeklyHours ?? null,
        verification_plan: data.verificationPlan,
      },
    },
    { onConflict: "listing_id" },
  );

  // Record self-reported aggregate KPI snapshot (NEVER marked verified!)
  if (
    data.mrrMinor !== undefined ||
    data.monthlyProfitMinor !== undefined ||
    data.grossMarginBps !== undefined ||
    data.churnRateBps !== undefined ||
    data.activeCustomers !== undefined ||
    data.monthlyVisitors !== undefined
  ) {
    const todayUtc = new Date().toISOString().slice(0, 10);
    await supabase.from("business_metrics").upsert(
      {
        listing_id: targetId,
        metric_date: todayUtc,
        currency_code: data.currencyCode,
        mrr_minor: data.mrrMinor ?? null,
        arr_minor: data.mrrMinor !== undefined ? data.mrrMinor * 12 : null,
        monthly_profit_minor: data.monthlyProfitMinor ?? null,
        gross_margin_bps: data.grossMarginBps ?? null,
        churn_rate_bps: data.churnRateBps ?? null,
        active_customers: data.activeCustomers ?? null,
        monthly_visitors: data.monthlyVisitors ?? null,
        source_tier: "self_reported",
      },
      { onConflict: "listing_id,metric_date,source_tier" },
    );
  }

  await supabase.rpc("log_actor_audit_event", {
    p_action:
      data.intent === "submit_review"
        ? "listing.submitted_for_review"
        : existingId
          ? "listing.updated"
          : "listing.draft_created",
    p_resource_type: "listings",
    p_resource_id: targetId,
    p_metadata: { category: data.category, is_confidential: data.isConfidential },
  });

  revalidatePath("/dashboard/seller");
  revalidatePath("/dashboard/seller/listings");
  revalidatePath(`/dashboard/seller/listings/${targetId}`);

  return {
    status: "success",
    listingId: targetId,
    message:
      data.intent === "submit_review"
        ? "Listing submitted for moderator review. Revenue remains unverified until evidence is checked."
        : "Listing draft saved securely with confidential details separated.",
  };
}

/**
 * Legacy helper kept for compatibility — delegates validation consistently.
 */
export async function createListingDraftAction(
  prevState: SellerActionState,
  formData: FormData,
): Promise<SellerActionState> {
  const askingDollars = Number(formData.get("askingPriceDollars") ?? 0);
  const baseCheck = createListingSchema.safeParse({
    title: formData.get("title"),
    tagline: formData.get("tagline"),
    description: formData.get("description"),
    category: formData.get("category"),
    isConfidential: formData.get("isConfidential") === "on",
    ndaRequired: formData.get("ndaRequired") === "on",
    currencyCode: formData.get("currencyCode") || "USD",
    askingPriceMinor: Number.isFinite(askingDollars)
      ? majorToMinor(askingDollars)
      : 0,
    mrrMinor: parseOptionalMinor(formData.get("mrrDollars")),
    monthlyProfitMinor: parseOptionalMinor(formData.get("monthlyProfitDollars")),
    businessAgeMonths: Number(formData.get("businessAgeMonths") ?? 0),
    businessNamePrivate:
      String(formData.get("businessNamePrivate") ?? "").trim() || undefined,
    websiteUrlPrivate: String(formData.get("websiteUrlPrivate") ?? "").trim(),
    sellerReasonPrivate:
      String(formData.get("sellerReasonPrivate") ?? "").trim() || undefined,
  });

  if (!baseCheck.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: collectFieldErrors(baseCheck.error.issues),
    };
  }
  return saveListingWizardAction(prevState, formData);
}

export async function updateListingStatusAction(
  _prev: SellerActionState,
  formData: FormData,
): Promise<SellerActionState> {
  const listingId = String(formData.get("listingId") ?? "").trim();
  const targetStatus = String(formData.get("targetStatus") ?? "").trim() as ListingStatus;

  if (!listingId || !["pending_review", "paused", "archived"].includes(targetStatus)) {
    return { status: "error", message: "Invalid listing action." };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in with Supabase configured to manage listings." };
  }

  const { data: current } = await supabase
    .from("listings")
    .select("id, status")
    .eq("id", listingId)
    .eq("seller_id", session.userId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!current) {
    return { status: "error", message: "Listing not found or unauthorized." };
  }

  if (!canSellerTransitionListing(current.status as ListingStatus, targetStatus)) {
    return {
      status: "error",
      message: `Cannot move listing from "${current.status}" to "${targetStatus}".`,
    };
  }

  const { error } = await supabase
    .from("listings")
    .update({ status: targetStatus })
    .eq("id", listingId)
    .eq("seller_id", session.userId);

  if (error) {
    return { status: "error", message: "Could not update listing status." };
  }

  await supabase.rpc("log_actor_audit_event", {
    p_action: `listing.status_${targetStatus}`,
    p_resource_type: "listings",
    p_resource_id: listingId,
    p_metadata: { from: current.status, to: targetStatus },
  });

  revalidatePath("/dashboard/seller");
  revalidatePath("/dashboard/seller/listings");
  revalidatePath(`/dashboard/seller/listings/${listingId}`);
  return { status: "success", message: `Listing updated to "${targetStatus}".` };
}

export async function deleteDraftListingAction(
  _prev: SellerActionState,
  formData: FormData,
): Promise<SellerActionState> {
  const listingId = String(formData.get("listingId") ?? "").trim();
  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session || !listingId) {
    return { status: "error", message: "Authentication and valid listing ID are required." };
  }

  const { error } = await supabase
    .from("listings")
    .delete()
    .eq("id", listingId)
    .eq("seller_id", session.userId)
    .eq("status", "draft");

  if (error) {
    return { status: "error", message: "Only your own draft listings can be deleted." };
  }

  revalidatePath("/dashboard/seller");
  revalidatePath("/dashboard/seller/listings");
  return { status: "success", message: "Draft listing deleted." };
}

export async function reviewAccessRequestAction(
  _prev: SellerActionState,
  formData: FormData,
): Promise<SellerActionState> {
  const parsed = reviewAccessRequestSchema.safeParse({
    requestId: formData.get("requestId"),
    decision: formData.get("decision"),
  });
  if (!parsed.success) {
    return { status: "error", message: "Invalid access request decision." };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in to review confidential access requests." };
  }

  const { data: reqRow } = await supabase
    .from("access_requests")
    .select("id, listing_id, buyer_id, listings!inner(seller_id)")
    .eq("id", parsed.data.requestId)
    .maybeSingle();

  const listingOwner = (reqRow?.listings as { seller_id?: string } | null)?.seller_id;
  if (!reqRow || listingOwner !== session.userId) {
    return { status: "error", message: "Access request not found or unauthorized." };
  }

  const { error } = await supabase
    .from("access_requests")
    .update({
      status: parsed.data.decision,
      reviewed_by: session.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.requestId);

  if (error) {
    return { status: "error", message: "Could not update access request." };
  }

  await supabase.rpc("log_actor_audit_event", {
    p_action: `access_request.${parsed.data.decision}`,
    p_resource_type: "access_requests",
    p_resource_id: reqRow.id,
    p_metadata: { listing_id: reqRow.listing_id },
  });

  revalidatePath(`/dashboard/seller/listings/${reqRow.listing_id}`);
  return {
    status: "success",
    message: `Access request marked as ${parsed.data.decision}.`,
  };
}

export async function requestVerificationAction(
  _prev: SellerActionState,
  formData: FormData,
): Promise<SellerActionState> {
  const parsed = verificationRequestSchema.safeParse({
    listingId: formData.get("listingId"),
    verificationType: formData.get("verificationType"),
    provider: String(formData.get("provider") ?? "").trim() || undefined,
    notes: String(formData.get("notes") ?? "").trim() || undefined,
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Select a valid listing and verification type.",
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in with Supabase configured to request verification." };
  }

  if (
    parsed.data.verificationType === "revenue_provider" &&
    !canPerformSensitiveFinancialAction(session)
  ) {
    return {
      status: "error",
      message: "Step-up MFA (AAL2) is required before requesting revenue provider connections.",
    };
  }

  const { data: owned } = await supabase
    .from("listings")
    .select("id")
    .eq("id", parsed.data.listingId)
    .eq("seller_id", session.userId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!owned) {
    return { status: "error", message: "Listing not found or unauthorized." };
  }

  const { error } = await supabase.from("business_verifications").insert({
    listing_id: parsed.data.listingId,
    requested_by: session.userId,
    verification_type: parsed.data.verificationType,
    provider: parsed.data.provider ?? null,
    status: "pending",
    evidence_summary: parsed.data.notes ? { seller_note: parsed.data.notes } : {},
  });

  if (error) {
    return { status: "error", message: "Unable to create verification request." };
  }

  revalidatePath("/dashboard/seller/verification");
  return {
    status: "success",
    message:
      "Verification request submitted as pending. No verified badge is applied until review or API sync succeeds.",
  };
}

export async function respondToOfferAction(
  _prev: SellerActionState,
  formData: FormData,
): Promise<SellerActionState> {
  const offerId = String(formData.get("offerId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();

  if (!offerId || !["accept", "decline"].includes(decision)) {
    return { status: "error", message: "Invalid offer action." };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in to respond to offers." };
  }

  if (decision === "accept") {
    if (!canPerformSensitiveFinancialAction(session)) {
      return {
        status: "error",
        message: "Step-up MFA (AAL2) is required to accept a formal offer.",
      };
    }

    const { error } = await supabase.rpc("accept_offer_atomic", {
      p_offer_id: offerId,
    });
    if (error) {
      return { status: "error", message: "Unable to accept offer. Verify it is still active and MFA AAL2 is enabled." };
    }
    revalidatePath("/dashboard/seller/offers");
    revalidatePath("/dashboard/buyer/acquisitions");
    return { status: "success", message: "Offer accepted and acquisition deal created." };
  }

  const { error } = await supabase
    .from("offers")
    .update({ status: "declined" })
    .eq("id", offerId)
    .eq("seller_id", session.userId)
    .in("status", ["submitted", "countered"]);

  if (error) {
    return { status: "error", message: "Unable to decline offer." };
  }

  revalidatePath("/dashboard/seller/offers");
  return { status: "success", message: "Offer declined." };
}

export async function submitCounterOfferAction(
  _prev: SellerActionState,
  formData: FormData,
): Promise<SellerActionState> {
  const amountDollars = Number(formData.get("amountDollars") ?? 0);
  const parsed = counterOfferSchema.safeParse({
    parentOfferId: formData.get("parentOfferId"),
    amountMinor: Number.isFinite(amountDollars) ? majorToMinor(amountDollars) : 0,
    structure: formData.get("structure") || "all_cash",
    termsSummary: formData.get("termsSummary"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Check your counteroffer amount and terms.",
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }

  const supabase = await createServerSupabaseClient();
  const session = await getAuthenticatedSession();
  if (!supabase || !session) {
    return { status: "error", message: "Sign in to submit a counteroffer." };
  }

  if (!canPerformSensitiveFinancialAction(session)) {
    return {
      status: "error",
      message: "Step-up MFA (AAL2) is required to submit a formal counteroffer.",
    };
  }

  const { data: parent } = await supabase
    .from("offers")
    .select("id, listing_id, buyer_id, seller_id, currency_code, status")
    .eq("id", parsed.data.parentOfferId)
    .maybeSingle();

  if (
    !parent ||
    (parent.seller_id !== session.userId && parent.buyer_id !== session.userId) ||
    !["submitted", "countered"].includes(parent.status)
  ) {
    return { status: "error", message: "Parent offer not found or no longer actionable." };
  }

  const { error } = await supabase.from("offers").insert({
    listing_id: parent.listing_id,
    buyer_id: parent.buyer_id,
    seller_id: parent.seller_id,
    created_by: session.userId,
    parent_offer_id: parent.id,
    amount_minor: parsed.data.amountMinor,
    currency_code: parent.currency_code,
    structure: parsed.data.structure,
    terms_summary: parsed.data.termsSummary,
    status: "countered",
  });

  if (error) {
    return {
      status: "error",
      message:
        "Counteroffer insertion requires a server-side service role policy or configured Supabase RPC.",
    };
  }

  await supabase.rpc("log_actor_audit_event", {
    p_action: "offer.countered",
    p_resource_type: "offers",
    p_resource_id: parent.id,
    p_metadata: { amount_minor: parsed.data.amountMinor, structure: parsed.data.structure },
  });

  revalidatePath("/dashboard/seller/offers");
  revalidatePath("/dashboard/buyer/offers");
  return { status: "success", message: "Counteroffer recorded." };
}
