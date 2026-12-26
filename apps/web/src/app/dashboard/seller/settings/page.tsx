import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileSettingsForm } from "@/components/dashboard/profile-settings-form";
import { MfaManager } from "@/components/auth/mfa-manager";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession, isPrivilegedRole } from "@/modules/auth/authorization";
import { getMfaSecurityState } from "@/modules/auth/mfa-actions";

export const metadata = { title: "Seller Settings" };

export default async function SellerSettingsPage() {
  const [session, mfaState, supabase] = await Promise.all([
    getAuthenticatedSession(),
    getMfaSecurityState(),
    createServerSupabaseClient(),
  ]);

  const { data: profile } =
    supabase && session
      ? await supabase
          .from("profiles")
          .select("display_name, bio, country_code")
          .eq("id", session.userId)
          .maybeSingle()
      : { data: null };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Seller Account &amp; Security Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your public profile, account roles, and MFA assurance level.
          </p>
        </div>
        <Link
          href="/dashboard/buyer"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          Switch to Buyer Dashboard
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Public profile</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileSettingsForm
            initialDisplayName={profile?.display_name ?? ""}
            initialBio={profile?.bio ?? ""}
            initialCountryCode={profile?.country_code ?? ""}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-4 w-4 text-brand-600" />
            Multi-Factor Authentication (MFA)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs leading-relaxed text-slate-500">
            MFA is <strong>mandatory for administrators &amp; moderators</strong>,{" "}
            <strong>recommended for sellers</strong>, and{" "}
            <strong>required (AAL2) for sensitive financial operations</strong>{" "}
            (connecting revenue providers, submitting/countering/accepting offers).
          </p>
          <MfaManager
            state={mfaState}
            isPrivileged={isPrivilegedRole(session?.roles ?? [])}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Assigned roles</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {(session?.roles ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">Sign in to inspect assigned roles.</p>
          ) : (
            (session?.roles ?? []).map((role) => (
              <Badge key={role} variant="purple" className="uppercase">
                {role}
              </Badge>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
