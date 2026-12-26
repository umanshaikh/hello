import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { MfaChallengeForm } from "@/components/auth/mfa-challenge-form";
import { buttonVariants } from "@/components/ui/button";
import { logoutAction } from "@/modules/auth/actions";
import { getMfaSecurityState } from "@/modules/auth/mfa-actions";
import { sanitizeRedirectPath } from "@/modules/auth/policies";

export const metadata = { title: "MFA Verification" };

export default async function MfaChallengePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeRedirectPath(params.next, "/dashboard/seller");
  const mfaState = await getMfaSecurityState();

  if (mfaState.configured && !mfaState.signedIn) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  if (mfaState.signedIn && mfaState.aal === "aal2") {
    redirect(nextPath);
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/50">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mb-6 text-center">
            <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-navy-900">
              Two-factor verification
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Enter the 6-digit code from your authenticator app to elevate this
              session to <code>AAL2</code>.
            </p>
          </div>

          {!mfaState.configured ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              Supabase credentials are not configured yet in{" "}
              <code>apps/web/.env.local</code>.
            </div>
          ) : mfaState.verifiedFactors.length === 0 ? (
            <div className="space-y-4 text-center text-sm text-slate-600">
              <p>No verified authenticator apps are enrolled on this account yet.</p>
              <Link
                href="/dashboard/seller/settings#mfa"
                className={buttonVariants({ size: "sm" })}
              >
                Enroll TOTP MFA
              </Link>
            </div>
          ) : (
            <MfaChallengeForm
              factors={mfaState.verifiedFactors}
              nextPath={nextPath}
            />
          )}

          <div className="mt-6 flex items-center justify-center">
            <form action={logoutAction}>
              <button
                type="submit"
                className="text-xs font-medium text-slate-500 hover:text-navy-900"
              >
                Sign out and use another account
              </button>
            </form>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
