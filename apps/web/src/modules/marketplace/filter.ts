import type { MarketplaceFilterInput } from "@bm/shared";
import type { PublicMarketplaceListing } from "./sample-listings";

export interface FilteredMarketplaceResult {
  items: PublicMarketplaceListing[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Pure, testable filtering, sorting, and pagination helper for marketplace listings.
 */
export function filterMarketplaceListings(
  listings: readonly PublicMarketplaceListing[],
  filters: MarketplaceFilterInput,
): FilteredMarketplaceResult {
  const query = filters.q?.trim().toLowerCase() ?? "";

  const matched = listings.filter((item) => {
    if (filters.category && item.category !== filters.category) {
      return false;
    }

    if (filters.verification) {
      // Strict trust rule: sample records are never returned as genuinely platform verified
      if (
        filters.verification === "provider_verified" &&
        (item.isSample || item.verificationTier !== "provider_verified")
      ) {
        return false;
      }
      if (
        filters.verification === "document_verified" &&
        (item.isSample || item.verificationTier !== "document_verified")
      ) {
        return false;
      }
      if (
        (filters.verification === "self_reported" ||
          filters.verification === "unverified") &&
        item.verificationTier !== filters.verification
      ) {
        return false;
      }
    }

    if (
      filters.minPrice !== undefined &&
      item.askingPriceMinor < filters.minPrice
    ) {
      return false;
    }

    if (
      filters.maxPrice !== undefined &&
      item.askingPriceMinor > filters.maxPrice
    ) {
      return false;
    }

    if (
      filters.minMrr !== undefined &&
      (item.mrrMinor === null || item.mrrMinor < filters.minMrr)
    ) {
      return false;
    }

    if (
      filters.minProfit !== undefined &&
      (item.monthlyProfitMinor === null ||
        item.monthlyProfitMinor < filters.minProfit)
    ) {
      return false;
    }

    if (query) {
      const haystack = [
        item.title,
        item.tagline,
        item.description,
        item.category,
        ...item.highlights,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...matched].sort((a, b) => {
    switch (filters.sort) {
      case "price_asc":
        return a.askingPriceMinor - b.askingPriceMinor;
      case "price_desc":
        return b.askingPriceMinor - a.askingPriceMinor;
      case "mrr_desc":
        return (b.mrrMinor ?? -1) - (a.mrrMinor ?? -1);
      case "newest":
        return (
          new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
        );
      case "featured":
      default:
        if (a.isFeatured !== b.isFeatured) {
          return a.isFeatured ? -1 : 1;
        }
        return (
          new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
        );
    }
  });

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
  const safePage = Math.min(Math.max(1, filters.page), totalPages);
  const start = (safePage - 1) * filters.pageSize;

  return {
    items: sorted.slice(start, start + filters.pageSize),
    total,
    page: safePage,
    pageSize: filters.pageSize,
    totalPages,
  };
}
