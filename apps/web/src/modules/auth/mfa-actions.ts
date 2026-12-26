"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { mfaCodeSchema, mfaEnrollSchema, mfaFactorIdSchema } from "@bm/shared";
import { checkRateLimit, hashRateLimitKey } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "./authorization";
import {
  canRemoveMfaFactor,
  isActiveAccount,
  isValidQrCodeDataUrl,
  sanitizeRedirectPath,
  toSafeAuthErrorMessage,
  type AssuranceLevel,
} from "./policies";

export interface MfaFactorSummary {
  id: string;
  friendlyName: string;
  status: "verified" | "unverified";
  createdAt: string;
}

export interface MfaSecurityState {
  configured: boolean;
  signedIn: boolean;
  aal: AssuranceLevel;
  nextAal: AssuranceLevel;
  verifiedFactors: MfaFactorSummary[];
  unverifiedFactors: MfaFactorSummary[];
}

export interface MfaEnrollActionState {
  status: "idle" | "enrolled" | "error";
  message?: string;
  factorId?: string;
  qrCode?: string;
  secret?: string;
  friendlyName?: string;
}

export interface MfaActionState {
  status: "idle" | "success" | "error";
  message?: string;
}

export async function getMfaSecurityState(): Promise<MfaSecurityState> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      configured: false,
      signedIn: false,
      aal: "aal1",
      nextAal: "aal1",
      verifiedFactors: [],
      unverifiedFactors: [],
    };
  }

  const session = await getAuthenticatedSession();
  if (!session) {
    return {
      configured: true,
      signedIn: false,
      aal: "aal1",
      nextAal: "aal1",
      verifiedFactors: [],
      unverifiedFactors: [],
    };
  }

  const { data: factorsData } = await supabase.auth.mfa.listFactors();
  const totpList = factorsData?.totp ?? [];

  const mapFactor = (f: (typeof totpList)[number]): MfaFactorSummary => ({
    id: f.id,
    friendlyName: f.friendly_name || "Authenticator App",
    status: f.status === "verified" ? "verified" : "unverified",
    createdAt: f.created_at,
  });

  return {
    configured: true,
    signedIn: true,
    aal: session.aal,
    nextAal: session.nextAal ?? session.aal,
    verifiedFactors: totpList.filter((f) => f.status === "verified").map(mapFactor),
    unverifiedFactors: totpList.filter((f) => f.status !== "verified").map(mapFactor),
  };
}

export async function enrollTotpMfaAction(
  _prev: MfaEnrollActionState,
  formData: FormData,
): Promise<MfaEnrollActionState> {
  const parsed = mfaEnrollSchema.safeParse({
    friendlyName: String(formData.get("friendlyName") ?? "Authenticator App").trim() || "Authenticator App",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Invalid authenticator label.",
    };
  }

  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();
  if (!supabase || !session || !isActiveAccount(session)) {
    return { status: "error", message: "Sign in with an active account to set up MFA." };
  }

  const rl = await checkRateLimit({
    key: `mfa:enroll:${hashRateLimitKey(session.userId)}`,
    limit: 5,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return {
      status: "error",
      message:
        rl.backend === "unavailable"
          ? "Security rate-limit service is temporarily unavailable. Please try again shortly."
          : "Too many MFA setup attempts. Please wait a few minutes and try again.",
    };
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: parsed.data.friendlyName,
  });

  if (error || !data?.totp || !isValidQrCodeDataUrl(data.totp.qr_code)) {
    return { status: "error", message: toSafeAuthErrorMessage("mfa_enroll") };
  }

  return {
    status: "enrolled",
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
    friendlyName: parsed.data.friendlyName,
    message: "Scan the QR code with your authenticator app and enter the 6-digit code below.",
  };
}

export async function verifyTotpMfaAction(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const factorParsed = mfaFactorIdSchema.safeParse(formData.get("factorId"));
  const codeParsed = mfaCodeSchema.safeParse(formData.get("code"));

  if (!factorParsed.success || !codeParsed.success) {
    return {
      status: "error",
      message: codeParsed.success
        ? "Invalid MFA factor."
        : codeParsed.error.issues[0]?.message ?? "Enter a valid 6-digit code.",
    };
  }

  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();
  if (!supabase || !session || !isActiveAccount(session)) {
    return { status: "error", message: "Sign in with an active account to verify MFA." };
  }

  const rl = await checkRateLimit({
    key: `mfa:verify:${hashRateLimitKey(session.userId)}`,
    limit: 5,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return {
      status: "error",
      message:
        rl.backend === "unavailable"
          ? "Security rate-limit service is temporarily unavailable. Please try again shortly."
          : "Too many verification attempts. Please wait a minute and try again.",
    };
  }

  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factorParsed.data,
    code: codeParsed.data,
  });

  if (error) {
    return { status: "error", message: toSafeAuthErrorMessage("mfa_verify") };
  }

  const redirectNextRaw = formData.get("next");
  revalidatePath("/dashboard/buyer/settings");
  revalidatePath("/dashboard/seller/settings");
  revalidatePath("/admin");
  revalidatePath("/admin/settings");

  if (typeof redirectNextRaw === "string" && redirectNextRaw.trim()) {
    redirect(sanitizeRedirectPath(redirectNextRaw, "/dashboard/seller"));
  }

  return {
    status: "success",
    message: "MFA verified. Your session is now elevated to AAL2.",
  };
}

export async function unenrollTotpMfaAction(
  _prev: MfaActionState,
  formData: FormData,
): Promise<MfaActionState> {
  const factorParsed = mfaFactorIdSchema.safeParse(formData.get("factorId"));
  if (!factorParsed.success) {
    return { status: "error", message: "Invalid MFA factor ID." };
  }

  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();
  if (!supabase || !session || !isActiveAccount(session)) {
    return { status: "error", message: "Authentication required." };
  }

  const rl = await checkRateLimit({
    key: `mfa:unenroll:${hashRateLimitKey(session.userId)}`,
    limit: 5,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return {
      status: "error",
      message:
        rl.backend === "unavailable"
          ? "Security rate-limit service is temporarily unavailable."
          : "Too many MFA removal attempts. Please wait a few minutes.",
    };
  }

  const { data: factorsData } = await supabase.auth.mfa.listFactors();
  const totpList = factorsData?.totp ?? [];
  const target = totpList.find((f) => f.id === factorParsed.data);
  if (!target) {
    return { status: "error", message: "MFA factor not found." };
  }

  const verifiedCount = totpList.filter((f) => f.status === "verified").length;
  const guard = canRemoveMfaFactor({
    roles: session.roles,
    aal: session.aal,
    verifiedFactorCount: verifiedCount,
    targetIsVerified: target.status === "verified",
  });
  if (!guard.allowed) {
    return { status: "error", message: guard.reason };
  }

  const { error } = await supabase.auth.mfa.unenroll({
    factorId: factorParsed.data,
  });
  if (error) {
    return { status: "error", message: toSafeAuthErrorMessage("mfa_unenroll") };
  }

  // Immediately refresh session so JWT drops from aal2 -> aal1 when needed
  await supabase.auth.refreshSession();

  revalidatePath("/dashboard/buyer/settings");
  revalidatePath("/dashboard/seller/settings");
  revalidatePath("/admin/settings");
  return { status: "success", message: "Authenticator factor removed." };
}
