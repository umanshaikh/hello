import { Bot, FileCheck2, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "How It Works" };

export default function HowItWorksPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-4xl font-bold tracking-tight text-navy-900">
          How BUSINESS-MARKETPLACE works
        </h1>
        <p className="mt-3 max-w-2xl text-base text-slate-600">
          Designed around confidentiality, verifiable evidence, and disciplined
          security so founders and buyers can negotiate with confidence.
        </p>

        <section id="verification" className="mt-12 rounded-2xl border border-slate-200 p-7">
          <div className="flex items-center gap-2.5 text-brand-700">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="text-xl font-bold text-navy-900">
              Revenue verification tiers
            </h2>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="rounded-xl bg-emerald-50/70 p-4 border border-emerald-200">
              <h3 className="text-sm font-semibold text-emerald-900">Platform verified</h3>
              <p className="mt-1 text-xs text-emerald-800 leading-relaxed">
                Read-only API connection (Stripe first; Razorpay under evaluation
                for Indian businesses). Refreshed periodically with anomaly checks.
              </p>
            </div>
            <div className="rounded-xl bg-sky-50/70 p-4 border border-sky-200">
              <h3 className="text-sm font-semibold text-sky-900">Document verified</h3>
              <p className="mt-1 text-xs text-sky-800 leading-relaxed">
                Financial statements reviewed by moderators after passing
                self-hosted ClamAV malware scanning in our private R2 bucket.
              </p>
            </div>
            <div className="rounded-xl bg-amber-50/70 p-4 border border-amber-200">
              <h3 className="text-sm font-semibold text-amber-900">Seller reported</h3>
              <p className="mt-1 text-xs text-amber-800 leading-relaxed">
                Provided directly by the seller without third-party confirmation.
                Always clearly labelled so buyers can assess accurately.
              </p>
            </div>
          </div>
        </section>

        <section id="security" className="mt-8 rounded-2xl border border-slate-200 p-7">
          <div className="flex items-center gap-2.5">
            <Lock className="h-5 w-5 text-brand-600" />
            <h2 className="text-xl font-bold text-navy-900">
              Security & confidentiality architecture
            </h2>
          </div>
          <ul className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
            <li className="flex gap-2"><FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> Separate database table for confidential domains and names.</li>
            <li className="flex gap-2"><FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> PostgreSQL Row Level Security (RLS) on all 20 tables.</li>
            <li className="flex gap-2"><FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> Mandatory MFA for admins and sensitive financial actions.</li>
            <li className="flex gap-2"><FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> No escrow or custody of buyer/seller funds in-platform.</li>
          </ul>
        </section>

        <section id="ai" className="mt-8 rounded-2xl border border-amber-200 bg-amber-50/60 p-7">
          <div className="flex items-center gap-2.5">
            <Bot className="h-5 w-5 text-amber-800" />
            <h2 className="text-xl font-bold text-navy-900">
              AI valuation disclaimer
            </h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-amber-950">
            Upcoming AI-powered valuations combine deterministic financial
            multiples with OpenAI structured explanations. They are{" "}
            <strong>estimates only</strong> and are never stored, displayed, or
            treated as verified financial information.
          </p>
        </section>

        <div className="mt-10 flex gap-3">
          <Link href="/explore" className={buttonVariants({ variant: "primary", size: "lg" })}>
            Explore Listings
          </Link>
          <Link href="/register" className={buttonVariants({ variant: "secondary", size: "lg" })}>
            Create Free Account
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
