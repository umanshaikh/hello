import type { DealStage, ListingStatus } from "@bm/shared";

const ALLOWED_SELLER_LISTING_TRANSITIONS: Record<ListingStatus, readonly ListingStatus[]> = {
  draft: ["pending_review", "archived"],
  changes_requested: ["pending_review", "archived"],
  pending_review: [],
  published: ["paused"],
  under_offer: [],
  sold: [],
  paused: ["pending_review", "archived"],
  rejected: ["archived"],
  archived: [],
};

const ALLOWED_DEAL_TRANSITIONS: Record<DealStage, readonly DealStage[]> = {
  loi_signed: ["due_diligence", "cancelled", "disputed"],
  due_diligence: ["asset_transfer", "cancelled", "disputed"],
  asset_transfer: ["completed", "disputed"],
  completed: [],
  cancelled: [],
  disputed: [],
};

export function canSellerTransitionListing(
  from: ListingStatus,
  to: ListingStatus,
): boolean {
  return ALLOWED_SELLER_LISTING_TRANSITIONS[from].includes(to);
}

export function canTransitionDealStage(
  from: DealStage,
  to: DealStage,
): boolean {
  return ALLOWED_DEAL_TRANSITIONS[from].includes(to);
}

/**
 * Pure helper validating and deduplicating up to 4 comparison listing IDs.
 */
export function normalizeCompareIds(raw: string | undefined, max = 4): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    if (result.length >= max) break;
  }
  return result;
}
