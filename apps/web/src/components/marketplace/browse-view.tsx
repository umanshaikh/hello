import { Info } from "lucide-react";
import {
  CATEGORY_LABELS,
  marketplaceFilterSchema,
  type AssetCategory,
} from "@bm/shared";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ExploreFilters } from "@/components/marketplace/explore-filters";
import { ListingCard } from "@/components/marketplace/listing-card";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { getAuthenticatedSession } from "@/modules/auth/authorization";
import { filterMarketplaceListings } from "@/modules/marketplace/filter";
import { SAMPLE_MARKETPLACE_LISTINGS } from "@/modules/marketplace/sample-listings";

export interface ExploreSearchParams {
  q?: string;
  category?: string;
  verification?: string;
  minPrice?: string;
  maxPrice?: string;
  minMrr?: string;
  minProfit?: string;
  sort?: string;
  page?: string;
}

function dollarsToMinor(raw: string | undefined): number | undefined {
  if (!raw || raw.trim() === "") return undefined;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return Math.round(parsed * 100);
}

export async function MarketplaceBrowseView({
  searchParams,
  fixedCategory,
  basePath = "/explore",
  heading,
  subheading,
}: {
  searchParams: ExploreSearchParams;
  fixedCategory?: AssetCategory;
  basePath?: string;
  heading: string;
  subheading: string;
}) {
  const session = await getAuthenticatedSession();

  const parsed = marketplaceFilterSchema.safeParse({
    q: searchParams.q || undefined,
    category: fixedCategory ?? (searchParams.category || undefined),
    verification: searchParams.verification || undefined,
    minPrice: dollarsToMinor(searchParams.minPrice),
    maxPrice: dollarsToMinor(searchParams.maxPrice),
    minMrr: dollarsToMinor(searchParams.minMrr),
    minProfit: dollarsToMinor(searchParams.minProfit),
    sort: searchParams.sort || "featured",
    page: searchParams.page || 1,
    pageSize: 6,
  });

  const filters = parsed.success
    ? parsed.data
    : { sort: "featured" as const, page: 1, pageSize: 6, category: fixedCategory };

  const result = filterMarketplaceListings(SAMPLE_MARKETPLACE_LISTINGS, filters);

  const buildHref = (targetPage: number) => {
    const query = new URLSearchParams();
    if (searchParams.q) query.set("q", searchParams.q);
    if (!fixedCategory && searchParams.category) {
      query.set("category", searchParams.category);
    }
    if (searchParams.verification) {
      query.set("verification", searchParams.verification);
    }
    if (searchParams.minPrice) query.set("minPrice", searchParams.minPrice);
    if (searchParams.maxPrice) query.set("maxPrice", searchParams.maxPrice);
    if (searchParams.minMrr) query.set("minMrr", searchParams.minMrr);
    if (searchParams.minProfit) query.set("minProfit", searchParams.minProfit);
    if (searchParams.sort) query.set("sort", searchParams.sort);
    query.set("page", String(targetPage));
    return `${basePath}?${query.toString()}`;
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/40">
      <Navbar isAuthenticated={Boolean(session)} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-navy-900">
            {heading}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">{subheading}</p>

          <div className="mt-4 inline-flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Listings shown here are <strong>sample preview records</strong>{" "}
              for interface testing. None are marked as platform verified.
            </span>
          </div>
        </div>

        <ExploreFilters
          basePath={basePath}
          fixedCategory={fixedCategory ? CATEGORY_LABELS[fixedCategory] : undefined}
          values={{
            q: searchParams.q,
            category: searchParams.category,
            verification: searchParams.verification,
            minPriceDollars: searchParams.minPrice,
            maxPriceDollars: searchParams.maxPrice,
            minMrrDollars: searchParams.minMrr,
            minProfitDollars: searchParams.minProfit,
            sort: searchParams.sort,
          }}
        />

        <div className="mt-8 flex items-center justify-between text-sm text-slate-600">
          <p>
            Showing <strong className="text-navy-900">{result.items.length}</strong>{" "}
            of <strong className="text-navy-900">{result.total}</strong>{" "}
            {result.total === 1 ? "listing" : "listings"}
          </p>
          <p className="text-xs text-slate-500">
            Page {result.page} of {result.totalPages}
          </p>
        </div>

        {result.items.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No matching listings found"
              description={
                searchParams.verification === "provider_verified" ||
                searchParams.verification === "document_verified"
                  ? "No live businesses have completed platform verification yet. Sample listings are strictly excluded from verified filters."
                  : "Try widening your price, revenue, or keyword filters to see available sample listings."
              }
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {result.items.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}

        <Pagination
          page={result.page}
          totalPages={result.totalPages}
          buildHref={buildHref}
        />
      </main>

      <Footer />
    </div>
  );
}
