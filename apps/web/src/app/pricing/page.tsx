import Link from "next/link";
import { Check } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Pricing" };

export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50/40">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <div className="text-center">
          <Badge variant="purple">Free Beta Now Open</Badge>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-navy-900">
            Simple, transparent pricing
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base text-slate-600">
            We are launching with a free beta to build high-trust liquidity.
            Success fees and optional subscriptions will be introduced later
            with advance notice.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border-2 border-brand-600 bg-white p-8 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-navy-900">Free Beta</h2>
              <Badge variant="verified">Current</Badge>
            </div>
            <p className="mt-4 text-4xl font-bold text-navy-900">
              $0 <span className="text-sm font-normal text-slate-500">/ month</span>
            </p>
            <p className="mt-2 text-sm text-slate-600">
              Full access for early founders and buyers validating the platform.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-700">
              {[
                "Browse and filter all marketplace categories",
                "Create anonymous draft listings",
                "One account for buying and selling",
                "Protected NDA & data room foundations",
                "Zero platform commission during beta",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-emerald-600" />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              href="/register"
              className={`${buttonVariants({ variant: "primary", size: "lg" })} mt-8 w-full`}
            >
              Join Free Beta
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-navy-900">
                Future Pro & Success Fees
              </h2>
              <Badge variant="neutral">Planned Later</Badge>
            </div>
            <p className="mt-4 text-4xl font-bold text-navy-900">TBD</p>
            <p className="mt-2 text-sm text-slate-600">
              Introduced after beta feedback with clear, founder-friendly terms.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-600">
              {[
                "Optional Seller & Buyer Pro subscriptions",
                "Success fees on completed acquisitions",
                "Priority listing placement & analytics",
                "Expanded multi-provider revenue connectors",
                "Team / fund organization workspaces",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-slate-400" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-8 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
              Note: BUSINESS-MARKETPLACE does not provide escrow or hold
              acquisition funds.
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
