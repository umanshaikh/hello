import Link from "next/link";
import {
  ArrowUpRight,
  Clock,
  FileCheck2,
  Info,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  CATEGORY_LABELS,
  VERIFICATION_LABELS,
  formatMoney,
  formatMultiple,
  type VerificationTier,
} from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { formatBusinessAge } from "@/lib/utils";
import type { PublicMarketplaceListing } from "@/modules/marketplace/sample-listings";

export function VerificationBadge({
  tier,
  isSample = false,
}: {
  tier: VerificationTier;
  isSample?: boolean;
}) {
  // STRICT TRUST RULE: Never show a verified badge unless genuine evidence exists.
  if (isSample && (tier === "provider_verified" || tier === "document_verified")) {
    return (
      <Badge variant="warning">
        <Info className="h-3 w-3" />
        Sample data
      </Badge>
    );
  }

  switch (tier) {
    case "provider_verified":
      return (
        <Badge variant="verified">
          <ShieldCheck className="h-3 w-3" />
          {VERIFICATION_LABELS.provider_verified}
        </Badge>
      );
    case "document_verified":
      return (
        <Badge variant="info">
          <FileCheck2 className="h-3 w-3" />
          {VERIFICATION_LABELS.document_verified}
        </Badge>
      );
    case "self_reported":
      return (
        <Badge variant="warning">
          <Info className="h-3 w-3" />
          {VERIFICATION_LABELS.self_reported}
        </Badge>
      );
    default:
      return <Badge variant="neutral">{VERIFICATION_LABELS.unverified}</Badge>;
  }
}

export function ListingCard({ listing }: { listing: PublicMarketplaceListing }) {
  const multiple = formatMultiple(
    listing.askingPriceMinor,
    listing.monthlyProfitMinor,
  );

  return (
    <Link
      href={`/listings/${listing.slug}`}
      className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-600/40 hover:shadow-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="purple">{CATEGORY_LABELS[listing.category]}</Badge>
          {listing.isSample ? (
            <Badge variant="neutral" className="text-[11px] font-semibold">
              Sample
            </Badge>
          ) : null}
        </div>
        <VerificationBadge
          tier={listing.verificationTier}
          isSample={listing.isSample}
        />
      </div>

      <h3 className="mt-4 flex items-start justify-between gap-2 text-base font-semibold leading-snug text-navy-900 group-hover:text-brand-700">
        <span>{listing.title}</span>
        <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-600" />
      </h3>

      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
        {listing.tagline}
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 sm:grid-cols-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Asking
          </p>
          <p className="mt-0.5 text-sm font-bold text-navy-900">
            {formatMoney(listing.askingPriceMinor, listing.currencyCode)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Monthly Rev
          </p>
          <p className="mt-0.5 text-sm font-semibold text-navy-900">
            {listing.mrrMinor !== null
              ? formatMoney(listing.mrrMinor, listing.currencyCode)
              : "Undisclosed"}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Profit / mo
          </p>
          <p className="mt-0.5 text-sm font-semibold text-navy-900">
            {listing.monthlyProfitMinor !== null
              ? formatMoney(listing.monthlyProfitMinor, listing.currencyCode)
              : "Private"}
          </p>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          Age: {formatBusinessAge(listing.businessAgeMonths)}
        </span>
        <div className="flex items-center gap-3">
          {listing.growthRateBps !== null ? (
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
              <TrendingUp className="h-3.5 w-3.5" />+
              {(listing.growthRateBps / 100).toFixed(1)}%
            </span>
          ) : null}
          {multiple ? (
            <span className="font-medium text-navy-700">{multiple} profit</span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
