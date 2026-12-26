import { BarChart3 } from "lucide-react";
import { formatMoney } from "@bm/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, TableShell } from "@/components/ui/states";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Seller Analytics" };

export default async function SellerAnalyticsPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  if (!supabase || !session) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Listing Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor views, watchlist saves, NDA requests, and offers using real database events.
          </p>
        </div>
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="Connect Supabase to view real analytics"
          description="We never fabricate analytics charts. Once configured and signed in, metrics aggregate strictly from your authorized listings."
        />
      </div>
    );
  }

  const [{ data: listings }, { data: accessReqs }, { data: offers }, { data: conversations }, { data: saved }] =
    await Promise.all([
      supabase
        .from("listings")
        .select("id, title, status, profile_views, asking_price_minor, currency_code")
        .eq("seller_id", session.userId)
        .is("deleted_at", null),
      supabase.from("access_requests").select("listing_id, status"),
      supabase
        .from("offers")
        .select("listing_id, amount_minor, currency_code, status")
        .eq("seller_id", session.userId),
      supabase
        .from("conversations")
        .select("listing_id")
        .eq("seller_id", session.userId),
      supabase.from("saved_listings").select("listing_id"),
    ]);

  const listingRows = listings ?? [];
  const totalViews = listingRows.reduce((s, l) => s + Number(l.profile_views ?? 0), 0);
  const ownedIds = new Set(listingRows.map((l) => l.id));

  const savesByListing = new Map<string, number>();
  for (const row of saved ?? []) {
    if (!ownedIds.has(row.listing_id)) continue;
    savesByListing.set(row.listing_id, (savesByListing.get(row.listing_id) ?? 0) + 1);
  }

  const reqsByListing = new Map<string, number>();
  let approvedReqs = 0;
  let totalReqs = 0;
  for (const row of accessReqs ?? []) {
    if (!ownedIds.has(row.listing_id)) continue;
    totalReqs += 1;
    if (row.status === "approved") approvedReqs += 1;
    reqsByListing.set(row.listing_id, (reqsByListing.get(row.listing_id) ?? 0) + 1);
  }

  const offersByListing = new Map<string, number>();
  const pipelineByCurrency = new Map<string, number>();
  for (const row of offers ?? []) {
    offersByListing.set(row.listing_id, (offersByListing.get(row.listing_id) ?? 0) + 1);
    if (row.status === "submitted" || row.status === "countered" || row.status === "accepted") {
      pipelineByCurrency.set(
        row.currency_code,
        (pipelineByCurrency.get(row.currency_code) ?? 0) + Number(row.amount_minor),
      );
    }
  }

  const inquiriesByListing = new Map<string, number>();
  for (const row of conversations ?? []) {
    inquiriesByListing.set(row.listing_id, (inquiriesByListing.get(row.listing_id) ?? 0) + 1);
  }

  const approvalRate = totalReqs > 0 ? Math.round((approvedReqs / totalReqs) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">
          Listing Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Real-time aggregates scoped strictly to your seller account.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1"><p className="text-xs uppercase text-slate-500">Total views</p></CardHeader>
          <CardContent className="text-3xl font-bold text-navy-900">{totalViews}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><p className="text-xs uppercase text-slate-500">NDA / access requests</p></CardHeader>
          <CardContent className="text-3xl font-bold text-navy-900">{totalReqs}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><p className="text-xs uppercase text-slate-500">Access approval rate</p></CardHeader>
          <CardContent className="text-3xl font-bold text-navy-900">{approvalRate}%</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><p className="text-xs uppercase text-slate-500">Active offer pipeline</p></CardHeader>
          <CardContent className="space-y-1">
            {pipelineByCurrency.size === 0 ? (
              <p className="text-2xl font-bold text-navy-900">$0</p>
            ) : (
              Array.from(pipelineByCurrency.entries()).map(([currency, amount]) => (
                <p key={currency} className="text-xl font-bold text-navy-900">
                  {formatMoney(amount, currency)}
                </p>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {listingRows.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="No listings to analyze yet"
          description="Create your first draft listing to begin tracking views, buyer saves, inquiries, and offers."
        />
      ) : (
        <Card>
          <CardHeader><CardTitle className="text-base">Performance by listing</CardTitle></CardHeader>
          <CardContent className="p-0">
            <TableShell headers={["Listing", "Views", "Saves", "Access Requests", "Inquiries", "Offers"]}>
              {listingRows.map((l) => (
                <tr key={l.id}>
                  <td className="px-5 py-3.5 font-medium text-navy-900">{l.title}</td>
                  <td className="px-5 py-3.5 text-slate-700">{l.profile_views}</td>
                  <td className="px-5 py-3.5 text-slate-700">{savesByListing.get(l.id) ?? 0}</td>
                  <td className="px-5 py-3.5 text-slate-700">{reqsByListing.get(l.id) ?? 0}</td>
                  <td className="px-5 py-3.5 text-slate-700">{inquiriesByListing.get(l.id) ?? 0}</td>
                  <td className="px-5 py-3.5 font-semibold text-navy-900">{offersByListing.get(l.id) ?? 0}</td>
                </tr>
              ))}
            </TableShell>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
