import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";

export const metadata = { title: "Forgot Password" };

export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50/50">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Reset your password
          </h1>
          <p className="mt-1.5 mb-6 text-sm text-slate-600">
            Enter your email and we will send a secure reset link if an account
            matches.
          </p>
          <ForgotPasswordForm />
          <p className="mt-6 text-center text-sm text-slate-600">
            <Link href="/login" className="font-semibold text-brand-600 hover:text-brand-700">
              Back to sign in
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
