import "server-only";
import type { AppRole } from "@bm/shared";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { AssuranceLevel, AuthenticatedSession } from "./policies";

export * from "./policies";

/**
 * Strict server-side session + role loader.
 * Always calls Supabase `auth.getUser()` (server-verified) and loads roles
 * from `public.user_roles` (never client-editable metadata).
 */
export async function getAuthenticatedSession(): Promise<AuthenticatedSession | null> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return null;
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const [{ data: roleRows }, { data: profile }, { data: aalData }] =
    await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", user.id),
      supabase
        .from("profiles")
        .select("display_name")
        .eq("id", user.id)
        .maybeSingle(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);

  const roles = (roleRows ?? [])
    .map((row) => row.role as AppRole)
    .filter((role): role is AppRole =>
      ["buyer", "seller", "moderator", "admin"].includes(role),
    );

  const aal: AssuranceLevel =
    aalData?.currentLevel === "aal2" ? "aal2" : "aal1";

  return {
    userId: user.id,
    email: user.email ?? null,
    roles,
    aal,
    displayName: profile?.display_name ?? user.email?.split("@")[0] ?? "Member",
  };
}
