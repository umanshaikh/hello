"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  canPerformAdminAction,
  canPerformModeratorAction,
  getAuthenticatedSession,
} from "@/modules/auth/authorization";

export interface AdminActionState {
  status: "idle" | "success" | "error";
  message?: string;
}

const userStatusSchema = z.object({
  userId: z.string().uuid(),
  status: z.enum(["active", "restricted", "suspended"]),
  reason: z.string().trim().min(5).max(500),
});

const listingDecisionSchema = z.object({
  listingId: z.string().uuid(),
  decision: z.enum(["published", "changes_requested", "rejected", "paused"]),
  note: z.string().trim().max(1000).optional(),
});

const verificationDecisionSchema = z.object({
  verificationId: z.string().uuid(),
  decision: z.enum(["verified", "rejected", "in_review", "revoked"]),
  notes: z.string().trim().min(5).max(2000),
});

const reportDecisionSchema = z.object({
  reportId: z.string().uuid(),
  status: z.enum(["investigating", "resolved", "dismissed"]),
  adminNotes: z.string().trim().max(3000).optional(),
  resolutionNote: z.string().trim().max(2000).optional(),
});

export async function adminUpdateUserStatusAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const parsed = userStatusSchema.safeParse({
    userId: formData.get("userId"),
    status: formData.get("status"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { status: "error", message: "Provide a valid user, status, and reason (min 5 chars)." };
  }

  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();
  if (!supabase || !session || !canPerformAdminAction(session)) {
    return { status: "error", message: "Admin role with MFA AAL2 is required." };
  }

  if (parsed.data.userId === session.userId) {
    return { status: "error", message: "You cannot restrict or suspend your own admin account." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.userId);

  if (error) {
    return { status: "error", message: "Failed to update user status." };
  }

  await supabase.rpc("log_actor_audit_event", {
    p_action: `admin.user_status_${parsed.data.status}`,
    p_resource_type: "profiles",
    p_resource_id: parsed.data.userId,
    p_metadata: { reason: parsed.data.reason },
  });

  revalidatePath("/admin/users");
  revalidatePath("/admin/audit-logs");
  return { status: "success", message: `Account updated to "${parsed.data.status}" and audited.` };
}

export async function adminModerateListingAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const parsed = listingDecisionSchema.safeParse({
    listingId: formData.get("listingId"),
    decision: formData.get("decision"),
    note: String(formData.get("note") ?? "").trim() || undefined,
  });
  if (!parsed.success) {
    return { status: "error", message: "Invalid moderation decision." };
  }

  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();
  if (!supabase || !session || !canPerformModeratorAction(session)) {
    return { status: "error", message: "Moderator or Admin role with MFA AAL2 is required." };
  }

  const updatePayload: Record<string, unknown> = { status: parsed.data.decision };
  if (parsed.data.decision === "published") {
    updatePayload.published_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("listings")
    .update(updatePayload)
    .eq("id", parsed.data.listingId);

  if (error) {
    return { status: "error", message: "Unable to apply moderation decision." };
  }

  await supabase.rpc("log_actor_audit_event", {
    p_action: `moderation.listing_${parsed.data.decision}`,
    p_resource_type: "listings",
    p_resource_id: parsed.data.listingId,
    p_metadata: { note: parsed.data.note ?? null },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/listings");
  revalidatePath("/admin/audit-logs");
  return { status: "success", message: `Listing set to "${parsed.data.decision}" and logged.` };
}

export async function adminDecideVerificationAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const parsed = verificationDecisionSchema.safeParse({
    verificationId: formData.get("verificationId"),
    decision: formData.get("decision"),
    notes: formData.get("notes"),
  });
  if (!parsed.success) {
    return { status: "error", message: "Decision and reviewer notes (min 5 chars) are required." };
  }

  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();
  if (!supabase || !session || !canPerformModeratorAction(session)) {
    return { status: "error", message: "Moderator or Admin role with MFA AAL2 is required." };
  }

  const { error } = await supabase
    .from("business_verifications")
    .update({
      status: parsed.data.decision,
      reviewed_by: session.userId,
      reviewer_notes: parsed.data.notes,
      verified_at:
        parsed.data.decision === "verified" ? new Date().toISOString() : null,
    })
    .eq("id", parsed.data.verificationId);

  if (error) {
    return { status: "error", message: "Failed to record verification decision." };
  }

  await supabase.rpc("log_actor_audit_event", {
    p_action: `verification.${parsed.data.decision}`,
    p_resource_type: "business_verifications",
    p_resource_id: parsed.data.verificationId,
    p_metadata: { reviewer_notes_length: parsed.data.notes.length },
  });

  revalidatePath("/admin/verifications");
  revalidatePath("/admin/audit-logs");
  return { status: "success", message: `Verification marked "${parsed.data.decision}".` };
}

export async function adminResolveReportAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const parsed = reportDecisionSchema.safeParse({
    reportId: formData.get("reportId"),
    status: formData.get("status"),
    adminNotes: String(formData.get("adminNotes") ?? "").trim() || undefined,
    resolutionNote: String(formData.get("resolutionNote") ?? "").trim() || undefined,
  });
  if (!parsed.success) {
    return { status: "error", message: "Invalid report action." };
  }

  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();
  if (!supabase || !session || !canPerformModeratorAction(session)) {
    return { status: "error", message: "Moderator or Admin role with MFA AAL2 is required." };
  }

  const { error } = await supabase
    .from("listing_reports")
    .update({
      status: parsed.data.status,
      assigned_to: session.userId,
      admin_notes: parsed.data.adminNotes ?? null,
      resolution_note: parsed.data.resolutionNote ?? null,
      resolved_at:
        parsed.data.status === "resolved" || parsed.data.status === "dismissed"
          ? new Date().toISOString()
          : null,
    })
    .eq("id", parsed.data.reportId);

  if (error) {
    return { status: "error", message: "Unable to update report." };
  }

  await supabase.rpc("log_actor_audit_event", {
    p_action: `report.${parsed.data.status}`,
    p_resource_type: "listing_reports",
    p_resource_id: parsed.data.reportId,
    p_metadata: {},
  });

  revalidatePath("/admin/reports");
  revalidatePath("/admin/audit-logs");
  return { status: "success", message: `Report marked "${parsed.data.status}".` };
}
