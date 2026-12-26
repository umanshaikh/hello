import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import {
  minorToMajor,
  type AssetCategory,
  type CurrencyCode,
} from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, TableShell } from "@/components/ui/states";
import { VerificationBadge } from "@/components/marketplace/listing-card";
import { ListingWizard } from "@/components/dashboard/listing-wizard";
import {
  AccessRequestReviewControls,
  ListingStatusActions,
} from "@/components/dashboard/seller-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Edit & Manage Listing" };

export default async function SellerListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  if (!supabase || !session) {
    return (
      <div className="space-y-6">
        <Link
          href="/dashboard/seller/listings"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to my listings
        </Link>
        <EmptyState
          title="Listing unavailable"
          description="Connect Supabase and sign in as the listing owner to edit details or review NDA access requests."
        />
      </div>
    );
  }

  const [{ data: listing }, { data: privateDetails }, { data: attrs }, { data: requests }] =
    await Promise.all([
      supabase
        .from("listings")
        .select(
          "id, title, tagline, description, category, status, verification_tier, asking_price_minor, mrr_minor, monthly_profit_minor, growth_rate_bps, business_age_months, currency_code, is_confidential, nda_required, profile_views",
        )
        .eq("id", id)
        .eq("seller_id", session.userId)
        .is("deleted_at", null)
        .maybeSingle(),
      supabase
        .from("listing_private_details")
        .select("business_name, website_url, legal_entity, transfer_assets_summary, seller_reason")
        .eq("listing_id", id)
        .maybeSingle(),
      supabase
        .from("listing_attributes")
        .select("attributes")
        .eq("listing_id", id)
        .maybeSingle(),
      supabase
        .from("access_requests")
        .select("id, buyer_id, message, status, created_at")
        .eq("listing_id", id)
        .order("created_at", { ascending: false }),
    ]);

  if (!listing) {
    return (
      <div className="space-y-6">
        <Link
          href="/dashboard/seller/listings"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to my listings
        </Link>
        <EmptyState
          title="Listing not found"
          description="Either this listing does not exist or it belongs to another seller (enforced by server-side ownership check and PostgreSQL RLS)."
        />
      </div>
    );
  }

  const attrObj = (attrs?.attributes ?? {}) as Record<string, unknown>;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            href="/dashboard/seller/listings"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-navy-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to my listings
          </Link>
          <h1 className="text-2xl font-bold text-navy-900">{listing.title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">{listing.status}</Badge>
            <VerificationBadge tier={listing.verification_tier} />
            <span className="text-xs text-slate-500">
              {listing.profile_views} views
            </span>
          </div>
        </div>

        <ListingStatusActions listingId={listing.id} status={listing.status} />
      </div>

      {/* Incoming Buyer Confidential Access Requests */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="h-4 w-4 text-brand-600" />
            Confidential Access Requests
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(requests ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">
              No buyer requests yet for this listing.
            </p>
          ) : (
            <TableShell headers={["Buyer", "Message", "Status", "Actions"]}>
              {(requests ?? []).map((req) => (
                <tr key={req.id}>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                    {req.buyer_id.slice(0, 8)}…
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-700 max-w-xs">
                    {req.message || "No note provided"}
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge variant="neutral">{req.status}</Badge>
                  </td>
                  <td className="px-5 py-3.5">
                    <AccessRequestReviewControls
                      requestId={req.id}
                      currentStatus={req.status}
                    />
                  </td>
                </tr>
              ))}
            </TableShell>
          )}
        </CardContent>
      </Card>

      {/* Edit via 8-step wizard */}
      <ListingWizard
        mode="edit"
        initial={{
          listingId: listing.id,
          title: listing.title,
          tagline: listing.tagline,
          description: listing.description,
          category: listing.category as AssetCategory,
          businessAgeMonths: listing.business_age_months,
          currencyCode: listing.currency_code as CurrencyCode,
          askingPriceDollars: String(minorToMajor(Number(listing.asking_price_minor))),
          mrrDollars:
            listing.mrr_minor !== null ? String(minorToMajor(Number(listing.mrr_minor))) : "",
          monthlyProfitDollars:
            listing.monthly_profit_minor !== null
              ? String(minorToMajor(Number(listing.monthly_profit_minor)))
              : "",
          growthPercent:
            listing.growth_rate_bps !== null ? String(listing.growth_rate_bps / 100) : "",
          weeklyHours: attrObj.weekly_hours ? String(attrObj.weekly_hours) : "",
          techStack: typeof attrObj.tech_stack === "string" ? attrObj.tech_stack : "",
          acquisitionChannels:
            typeof attrObj.acquisition_channels === "string"
              ? attrObj.acquisition_channels
              : "",
          verificationPlan:
            attrObj.verification_plan === "revenue_provider" ||
            attrObj.verification_plan === "document_review"
              ? attrObj.verification_plan
              : "self_reported",
          isConfidential: listing.is_confidential,
          ndaRequired: listing.nda_required,
          businessNamePrivate: privateDetails?.business_name ?? "",
          websiteUrlPrivate: privateDetails?.website_url ?? "",
          legalEntityPrivate: privateDetails?.legal_entity ?? "",
          transferAssetsPrivate: privateDetails?.transfer_assets_summary ?? "",
          sellerReasonPrivate: privateDetails?.seller_reason ?? "",
          currentStatus: listing.status,
        }}
      />
    </div>
  );
}
