import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileSettingsForm } from "@/components/dashboard/profile-settings-form";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Buyer Settings" };

export default async function BuyerSettingsPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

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
            Buyer Account Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your profile, multi-role capabilities, and MFA security status.
          </p>
        </div>
        <Link
          href="/dashboard/seller"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          Switch to Seller Dashboard
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile details</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileSettingsForm
            initialDisplayName={profile?.display_name ?? ""}
            initialBio={profile?.bio ?? ""}
            initialCountryCode={profile?.country_code ?? ""}
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Account roles</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {(session?.roles ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">Sign in to inspect assigned roles.</p>
            ) : (
              (session?.roles ?? []).map((role) => (
                <Badge key={role} variant="navy" className="uppercase">{role}</Badge>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-brand-600" />
              MFA Security Level
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-sm text-slate-600">
            <p>
              Current session:{" "}
              <strong className="text-navy-900">{session?.aal ?? "not signed in"}</strong>
            </p>
            <p className="text-xs text-slate-500">
              Submitting, countering, or accepting purchase offers strictly requires MFA (AAL2).
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
