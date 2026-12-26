import Link from "next/link";
import { ShieldAlert, Info } from "lucide-react";
import { redirect } from "next/navigation";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { buttonVariants } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import {
  canPerformModeratorAction,
  getAuthenticatedSession,
  isActiveAccount,
  isPrivilegedRole,
  requiresMfaChallenge,
} from "@/modules/auth/authorization";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const configured = isSupabaseConfigured();
  const session = await getAuthenticatedSession();

  if (configured) {
    if (!session) {
      redirect("/login?next=/admin");
    }
    // STRICT SECURITY: Require active account, admin/moderator role, AND MFA AAL2!
    if (!canPerformModeratorAction(session)) {
      const hasRoleButNeedsMfa =
        isActiveAccount(session) && isPrivilegedRole(session.roles);
      const hasVerifiedFactor = requiresMfaChallenge(session.aal, session.nextAal);

      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
          <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
            <ShieldAlert className="mx-auto h-8 w-8 text-rose-600" />
            <h1 className="mt-3 text-xl font-bold text-navy-900">
              {hasRoleButNeedsMfa ? "MFA verification required" : "Admin access denied"}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Privileged administrative routes strictly require an active account with the{" "}
              <strong>admin</strong> or <strong>moderator</strong> role and verified
              multi-factor authentication (<code>AAL2</code>).
            </p>
            {hasRoleButNeedsMfa ? (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {hasVerifiedFactor ? (
                  <Link
                    href="/mfa-challenge?next=/admin"
                    className={buttonVariants({ size: "sm" })}
                  >
                    Verify MFA code
                  </Link>
                ) : (
                  <Link
                    href="/dashboard/seller/settings#mfa"
                    className={buttonVariants({ size: "sm" })}
                  >
                    Set up TOTP MFA
                  </Link>
                )}
                <Link
                  href="/dashboard/seller"
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Back to dashboard
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      );
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/60 lg:flex-row">
      <AdminSidebar session={session} />
      <div className="flex-1">
        {!configured ? (
          <div className="border-b border-amber-200 bg-amber-50 px-6 py-3 text-xs text-amber-900">
            <span className="inline-flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0" />
              <span>
                <strong>Supabase not configured:</strong> Showing Admin Control
                Panel shell with empty live-data states. Privileged mutations
                enforce <code>admin</code>/<code>moderator</code> +{" "}
                <code>MFA AAL2</code> on the server and in PostgreSQL RLS.
              </span>
            </span>
          </div>
        ) : null}
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
