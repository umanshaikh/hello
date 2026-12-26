"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from "@bm/shared";
import { getAppUrl } from "@/lib/env";
import { checkRateLimit, extractClientIp, hashRateLimitKey } from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  requiresMfaChallenge,
  sanitizeRedirectPath,
  toSafeAuthErrorMessage,
} from "@/modules/auth/policies";

export interface AuthActionState {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
}

async function getClientIpHash(): Promise<string> {
  const hdrs = await headers();
  return hashRateLimitKey(extractClientIp(hdrs));
}

export async function loginAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] = issue.message;
    }
    return { status: "error", message: "Please fix the errors below.", fieldErrors };
  }

  const ip = await getClientIpHash();
  const emailHash = hashRateLimitKey(parsed.data.email.toLowerCase());
  const rl = await checkRateLimit({
    key: `auth:login:${ip}:${emailHash}`,
    limit: 10,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return {
      status: "error",
      message:
        rl.backend === "unavailable"
          ? "Authentication rate-limit service is temporarily unavailable."
          : "Too many login attempts. Please wait a minute and try again.",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      status: "error",
      message:
        "Supabase authentication is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in apps/web/.env.local to enable real sign-in.",
    };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { status: "error", message: toSafeAuthErrorMessage("login") };
  }

  const nextPath = sanitizeRedirectPath(
    typeof formData.get("next") === "string" ? String(formData.get("next")) : null,
    "/dashboard/seller",
  );

  // If the account has a verified MFA factor, require TOTP challenge (AAL2) before entering dashboards/admin
  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const currentLevel = aalData?.currentLevel === "aal2" ? "aal2" : "aal1";
  const nextLevel = aalData?.nextLevel === "aal2" ? "aal2" : "aal1";
  if (requiresMfaChallenge(currentLevel, nextLevel)) {
    redirect(`/mfa-challenge?next=${encodeURIComponent(nextPath)}`);
  }

  redirect(nextPath);
}

export async function registerAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = registerSchema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    password: formData.get("password"),
    accountIntent: formData.get("accountIntent") ?? "both",
    acceptTerms: formData.get("acceptTerms") === "on",
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] = issue.message;
    }
    return { status: "error", message: "Please review the highlighted fields.", fieldErrors };
  }

  const ip = await getClientIpHash();
  const rl = await checkRateLimit({
    key: `auth:register:${ip}`,
    limit: 6,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return {
      status: "error",
      message:
        rl.backend === "unavailable"
          ? "Registration rate-limit service is temporarily unavailable. Please try again shortly."
          : "Too many registration attempts. Please try again shortly.",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      status: "error",
      message:
        "Supabase authentication is not configured yet. Add your Supabase environment variables in apps/web/.env.local to enable account registration.",
    };
  }

  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${getAppUrl()}/auth/callback?next=/dashboard/seller`,
      data: {
        display_name: parsed.data.displayName,
        account_intent: parsed.data.accountIntent,
      },
    },
  });

  if (error) {
    return { status: "error", message: toSafeAuthErrorMessage("register") };
  }

  return {
    status: "success",
    message:
      "Check your email to verify your account. If an account already exists with that address, you can sign in instead.",
  };
}

export async function logoutAction() {
  const supabase = await createServerSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect("/");
}

export async function forgotPasswordAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Enter a valid email address.",
      fieldErrors: { email: "Enter a valid email address" },
    };
  }

  const ip = await getClientIpHash();
  const rl = await checkRateLimit({
    key: `auth:reset:${ip}`,
    limit: 5,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return {
      status: "error",
      message:
        rl.backend === "unavailable"
          ? "Password reset rate-limit service is temporarily unavailable. Please try again shortly."
          : "Too many reset requests. Please try again shortly.",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      status: "error",
      message:
        "Supabase authentication is not configured yet. Configure environment variables before sending password reset emails.",
    };
  }

  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getAppUrl()}/auth/callback?next=/reset-password`,
  });

  // Always return a non-leaking response regardless of account existence
  return {
    status: "success",
    message: toSafeAuthErrorMessage("reset"),
  };
}

export async function resetPasswordAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] = issue.message;
    }
    return { status: "error", message: "Please fix the errors below.", fieldErrors };
  }

  const ip = await getClientIpHash();
  const rl = await checkRateLimit({
    key: `auth:reset-confirm:${ip}`,
    limit: 5,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return {
      status: "error",
      message:
        rl.backend === "unavailable"
          ? "Password update service is temporarily unavailable. Please try again shortly."
          : "Too many password update attempts. Please wait a minute and try again.",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      status: "error",
      message: "Supabase authentication is not configured yet.",
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      status: "error",
      message: "Your reset session has expired. Please request a new password reset email.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      status: "error",
      message: "Reset link may have expired. Please request a new password reset email.",
    };
  }

  // Revoke other active sessions after a password change
  await supabase.auth.signOut({ scope: "others" });

  return {
    status: "success",
    message: "Your password has been updated and other active sessions were signed out.",
  };
}

export async function updateProfileAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = updateProfileSchema.safeParse({
    displayName: formData.get("displayName"),
    bio: formData.get("bio") || undefined,
    countryCode: formData.get("countryCode") || undefined,
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] = issue.message;
    }
    return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      status: "error",
      message: "Connect Supabase environment variables to persist profile updates.",
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "error", message: "You must be signed in to update your profile." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      bio: parsed.data.bio ?? null,
      country_code: parsed.data.countryCode ?? null,
    })
    .eq("id", user.id);

  if (error) {
    return { status: "error", message: "Unable to save profile changes right now." };
  }

  return { status: "success", message: "Profile updated." };
}
