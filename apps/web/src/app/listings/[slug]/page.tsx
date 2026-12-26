import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info, Lock, ShieldCheck, TrendingUp } from "lucide-react";
import { CATEGORY_LABELS, formatMoney, formatMultiple } from "@bm/shared";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { VerificationBadge } from "@/components/marketplace/listing-card";
import { formatBusinessAge } from "@/lib/utils";
import { SAMPLE_MARKETPLACE_LISTINGS } from "@/modules/marketplace/sample-listings";

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const listing = SAMPLE_MARKETPLACE_LISTINGS.find((item) => item.slug === slug);

  if (!listing) {
    notFound();
  }

  const multiple = formatMultiple(
    listing.askingPriceMinor,
    listing.monthlyProfitMinor,
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/40">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to marketplace
        </Link>

        {listing.isSample ? (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Sample preview listing:</strong> All figures shown below
              are illustrative placeholder data and do not represent a real
              business or verified financial information.
            </span>
          </div>
        ) : null}

        <div className="mt-6 grid gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="purple">{CATEGORY_LABELS[listing.category]}</Badge>
                <VerificationBadge
                  tier={listing.verificationTier}
                  isSample={listing.isSample}
                />
                {listing.isConfidential ? (
                  <Badge variant="neutral">
                    <Lock className="h-3 w-3" />
                    Confidential
                  </Badge>
                ) : null}
              </div>

              <h1 className="mt-4 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
                {listing.title}
              </h1>
              <p className="mt-2 text-base text-slate-600">{listing.tagline}</p>

              <div className="mt-6 grid grid-cols-2 gap-4 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-slate-500">Asking Price</p>
                  <p className="mt-1 text-lg font-bold text-navy-900">
                    {formatMoney(listing.askingPriceMinor, listing.currencyCode)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Monthly Rev</p>
                  <p className="mt-1 text-lg font-semibold text-navy-900">
                    {listing.mrrMinor !== null
                      ? formatMoney(listing.mrrMinor, listing.currencyCode)
                      : "Undisclosed"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Monthly Profit</p>
                  <p className="mt-1 text-lg font-semibold text-navy-900">
                    {listing.monthlyProfitMinor !== null
                      ? formatMoney(
                          listing.monthlyProfitMinor,
                          listing.currencyCode,
                        )
                      : "Private"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Age / Multiple</p>
                  <p className="mt-1 text-lg font-semibold text-navy-900">
                    {formatBusinessAge(listing.businessAgeMonths)}
                    {multiple ? ` · ${multiple}` : ""}
                  </p>
                </div>
              </div>

              <div className="mt-6">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Business Overview
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {listing.description}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap gap-2">
                {listing.highlights.map((h) => (
                  <Badge key={h} variant="neutral">
                    <TrendingUp className="h-3 w-3 text-emerald-600" />
                    {h}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-5 w-5 text-brand-600" />
                <div>
                  <h2 className="text-base font-semibold text-navy-900">
                    Protected private details & data room
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Product URLs, legal entity details, and financial documents
                    live in a separate RLS-protected table and private
                    ClamAV-scanned Cloudflare R2 bucket. Buyers must be approved
                    and accept the NDA before access is granted.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-navy-900">
                Interested in this business?
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Sign in to request NDA-gated access or message the seller.
              </p>
              <Link
                href="/login"
                className={`${buttonVariants({ variant: "primary", size: "lg" })} mt-5 w-full`}
              >
                Request Access
              </Link>
              <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                MFA required for formal financial offers
              </div>
            </div>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  );
}
