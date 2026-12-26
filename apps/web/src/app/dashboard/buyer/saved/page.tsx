import Link from "next/link";
import { Bookmark, Info, Scale } from "lucide-react";
import {
  CATEGORY_LABELS,
  MAX_COMPARE_LISTINGS,
  formatMoney,
  formatMultiple,
} from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, TableShell } from "@/components/ui/states";
import { VerificationBadge } from "@/components/marketplace/listing-card";
import { UnsaveListingButton } from "@/components/dashboard/buyer-controls";
import { formatBusinessAge } from "@/lib/utils";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";
import { normalizeCompareIds } from "@/modules/deals/transitions";
import {
  SAMPLE_MARKETPLACE_LISTINGS,
  type PublicMarketplaceListing,
} from "@/modules/marketplace/sample-listings";

export const metadata = { title: "Saved & Compare Businesses" };

export default async function BuyerSavedPage({
  searchParams,
}: {
  searchParams: Promise<{ compare?: string }>;
}) {
  const params = await searchParams;
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  let savedRows: Array<{
    id: string;
    slug: string;
    title: string;
    category: string;
    asking_price_minor: number;
    currency_code: string;
    mrr_minor: number | null;
    monthly_profit_minor: number | null;
    business_age_months: number;
    verification_tier: "unverified" | "self_reported" | "document_verified" | "provider_verified";
  }> = [];

  let recentRows: typeof savedRows = [];

  if (supabase && session) {
    const [{ data: saved }, { data: recent }] = await Promise.all([
      supabase
        .from("saved_listings")
        .select(
          "listing_id, listings(id, slug, title, category, asking_price_minor, currency_code, mrr_minor, monthly_profit_minor, business_age_months, verification_tier)",
        )
        .eq("user_id", session.userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("recently_viewed_listings")
        .select(
          "listing_id, viewed_at, listings(id, slug, title, category, asking_price_minor, currency_code, mrr_minor, monthly_profit_minor, business_age_months, verification_tier)",
        )
        .eq("user_id", session.userId)
        .order("viewed_at", { ascending: false })
        .limit(8),
    ]);

    savedRows = (saved ?? [])
      .map((r) => r.listings as unknown as (typeof savedRows)[number] | null)
      .filter((x): x is (typeof savedRows)[number] => Boolean(x));

    recentRows = (recent ?? [])
      .map((r) => r.listings as unknown as (typeof savedRows)[number] | null)
      .filter((x): x is (typeof savedRows)[number] => Boolean(x));
  }

  // Allow buyers to compare up to 4 live saved listings, or sample preview items via URL
  const selectedIds = normalizeCompareIds(params.compare, MAX_COMPARE_LISTINGS);
  const samplePool: PublicMarketplaceListing[] = SAMPLE_MARKETPLACE_LISTINGS;

  const comparedLive = savedRows.filter((row) => selectedIds.includes(row.id));
  const comparedSample =
    comparedLive.length === 0 && selectedIds.length > 0
      ? samplePool.filter((row) => selectedIds.includes(row.id))
      : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">
          Saved &amp; Compare Businesses
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Track bookmarked opportunities and compare up to {MAX_COMPARE_LISTINGS}{" "}
          businesses side-by-side.
        </p>
      </div>

      {/* Saved List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bookmark className="h-4 w-4 text-brand-600" />
            Saved businesses ({savedRows.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {savedRows.length === 0 ? (
            <EmptyState
              title="No saved businesses yet"
              description="Save published businesses while browsing once Supabase is connected. You can still test the 4-listing comparison tool below with sample preview records."
              action={
                <Link
                  href={`/dashboard/buyer/saved?compare=${samplePool
                    .slice(0, 3)
                    .map((s) => s.id)
                    .join(",")}`}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  <Scale className="h-4 w-4" />
                  Preview sample comparison
                </Link>
              }
            />
          ) : (
            <TableShell headers={["Listing", "Category", "Asking", "Revenue", "Verification", "Actions"]}>
              {savedRows.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const nextIds = isSelected
                  ? selectedIds.filter((id) => id !== item.id)
                  : [...selectedIds, item.id].slice(0, MAX_COMPARE_LISTINGS);
                return (
                  <tr key={item.id}>
                    <td className="px-5 py-3.5 font-medium text-navy-900">
                      <Link href={`/listings/${item.slug}`} className="hover:text-brand-600">
                        {item.title}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {CATEGORY_LABELS[item.category as keyof typeof CATEGORY_LABELS] ?? item.category}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-navy-900">
                      {formatMoney(Number(item.asking_price_minor), item.currency_code)}
                    </td>
                    <td className="px-5 py-3.5 text-sm text-slate-700">
                      {item.mrr_minor !== null
                        ? formatMoney(Number(item.mrr_minor), item.currency_code)
                        : "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <VerificationBadge tier={item.verification_tier} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/dashboard/buyer/saved?compare=${nextIds.join(",")}`}
                          className={buttonVariants({
                            variant: isSelected ? "primary" : "secondary",
                            size: "sm",
                          })}
                        >
                          {isSelected ? "Comparing" : "Compare"}
                        </Link>
                        <UnsaveListingButton listingId={item.id} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </TableShell>
          )}
        </CardContent>
      </Card>

      {/* Comparison Matrix (Up to 4 listings) */}
      {(comparedLive.length > 0 || comparedSample.length > 0) ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Scale className="h-4 w-4 text-brand-600" />
              Side-by-side comparison ({comparedLive.length + comparedSample.length}/{MAX_COMPARE_LISTINGS})
            </CardTitle>
            <Link
              href="/dashboard/buyer/saved"
              className="text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              Clear comparison
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {comparedSample.length > 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <Info className="h-4 w-4 shrink-0" />
                <span>
                  Comparing <strong>sample preview listings</strong> only — none are verified real businesses.
                </span>
              </div>
            ) : null}

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold uppercase text-slate-500">Metric</th>
                    {comparedLive.map((item) => (
                      <th key={item.id} className="px-4 py-3 text-sm font-semibold text-navy-900">
                        {item.title}
                      </th>
                    ))}
                    {comparedSample.map((item) => (
                      <th key={item.id} className="px-4 py-3 text-sm font-semibold text-navy-900">
                        <div className="flex flex-col gap-1">
                          <span>{item.title}</span>
                          <Badge variant="neutral" className="w-fit text-[10px]">Sample</Badge>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-3 text-xs font-medium text-slate-500">Category</td>
                    {comparedLive.map((i) => (
                      <td key={i.id} className="px-4 py-3">{CATEGORY_LABELS[i.category as keyof typeof CATEGORY_LABELS] ?? i.category}</td>
                    ))}
                    {comparedSample.map((i) => (
                      <td key={i.id} className="px-4 py-3">{CATEGORY_LABELS[i.category]}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs font-medium text-slate-500">Asking Price</td>
                    {comparedLive.map((i) => (
                      <td key={i.id} className="px-4 py-3 font-semibold">{formatMoney(Number(i.asking_price_minor), i.currency_code)}</td>
                    ))}
                    {comparedSample.map((i) => (
                      <td key={i.id} className="px-4 py-3 font-semibold">{formatMoney(i.askingPriceMinor, i.currencyCode)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs font-medium text-slate-500">Monthly Revenue</td>
                    {comparedLive.map((i) => (
                      <td key={i.id} className="px-4 py-3">{i.mrr_minor !== null ? formatMoney(Number(i.mrr_minor), i.currency_code) : "Undisclosed"}</td>
                    ))}
                    {comparedSample.map((i) => (
                      <td key={i.id} className="px-4 py-3">{i.mrrMinor !== null ? formatMoney(i.mrrMinor, i.currencyCode) : "Undisclosed"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs font-medium text-slate-500">Monthly Profit</td>
                    {comparedLive.map((i) => (
                      <td key={i.id} className="px-4 py-3">{i.monthly_profit_minor !== null ? formatMoney(Number(i.monthly_profit_minor), i.currency_code) : "Private"}</td>
                    ))}
                    {comparedSample.map((i) => (
                      <td key={i.id} className="px-4 py-3">{i.monthlyProfitMinor !== null ? formatMoney(i.monthlyProfitMinor, i.currencyCode) : "Private"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs font-medium text-slate-500">Profit Multiple</td>
                    {comparedLive.map((i) => (
                      <td key={i.id} className="px-4 py-3">{formatMultiple(Number(i.asking_price_minor), i.monthly_profit_minor) ?? "—"}</td>
                    ))}
                    {comparedSample.map((i) => (
                      <td key={i.id} className="px-4 py-3">{formatMultiple(i.askingPriceMinor, i.monthlyProfitMinor) ?? "—"}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs font-medium text-slate-500">Business Age</td>
                    {comparedLive.map((i) => (
                      <td key={i.id} className="px-4 py-3">{formatBusinessAge(i.business_age_months)}</td>
                    ))}
                    {comparedSample.map((i) => (
                      <td key={i.id} className="px-4 py-3">{formatBusinessAge(i.businessAgeMonths)}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-xs font-medium text-slate-500">Verification</td>
                    {comparedLive.map((i) => (
                      <td key={i.id} className="px-4 py-3"><VerificationBadge tier={i.verification_tier} /></td>
                    ))}
                    {comparedSample.map((i) => (
                      <td key={i.id} className="px-4 py-3"><VerificationBadge tier={i.verificationTier} isSample /></td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Recently Viewed */}
      <Card id="recent">
        <CardHeader>
          <CardTitle className="text-base">Recently viewed businesses</CardTitle>
        </CardHeader>
        <CardContent>
          {recentRows.length === 0 ? (
            <p className="text-sm text-slate-500">
              Listings you open while signed in are tracked privately in{" "}
              <code>recently_viewed_listings</code>.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {recentRows.map((item) => (
                <Link
                  key={item.id}
                  href={`/listings/${item.slug}`}
                  className="rounded-xl border border-slate-200 bg-white p-4 hover:border-brand-600/40"
                >
                  <p className="line-clamp-1 text-sm font-semibold text-navy-900">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {formatMoney(Number(item.asking_price_minor), item.currency_code)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
