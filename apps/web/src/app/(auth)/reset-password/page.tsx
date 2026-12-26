import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ResetPasswordForm } from "@/components/auth/auth-forms";

export const metadata = { title: "Set New Password" };

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50/50">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Choose a new password
          </h1>
          <p className="mt-1.5 mb-6 text-sm text-slate-600">
            Use at least 10 characters with uppercase, lowercase, and a number.
          </p>
          <ResetPasswordForm />
        </div>
      </main>
      <Footer />
    </div>
  );
}
