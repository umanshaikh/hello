import Link from "next/link";
import { Info, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { LoginForm } from "@/components/auth/auth-forms";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Sign In" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();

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
              Welcome back
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Sign in with Supabase Auth to manage listings, NDAs, and offers.
            </p>
          </div>

          {!configured ? (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>Setup needed:</strong> Supabase credentials are not yet
                configured in <code>apps/web/.env.local</code>. No fake login is
                enabled.
              </span>
            </div>
          ) : null}

          {params.error === "verification_failed" ? (
            <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              Email verification link expired or was invalid. Please try signing
              in or request a new link.
            </p>
          ) : null}

          <LoginForm nextPath={params.next} />

          <p className="mt-6 text-center text-sm text-slate-600">
            New to BUSINESS-MARKETPLACE?{" "}
            <Link
              href="/register"
              className="font-semibold text-brand-600 hover:text-brand-700"
            >
              Create an account
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
