import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { formatMoney } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, TableShell } from "@/components/ui/states";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Seller Dashboard" };

interface ActivityItem {
  id: string;
  type: string;
  summary: string;
  status: string;
  createdAt: string;
}

export default async function SellerOverviewPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  let totalListings = 0;
  let activeListings = 0;
  let pendingVerification = 0;
  let profileViews = 0;
  let buyerInquiries = 0;
  let receivedOffers = 0;
  const activity: ActivityItem[] = [];

  if (supabase && session) {
    const [
      { data: listings },
      { count: inquiries },
      { data: offerRows, count: offersCount },
      { data: verifRows },
    ] = await Promise.all([
      supabase
        .from("listings")
        .select("id, title, status, verification_tier, profile_views")
        .eq("seller_id", session.userId)
        .is("deleted_at", null),
      supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("seller_id", session.userId),
      supabase
        .from("offers")
        .select("id, amount_minor, currency_code, status, created_at, listings(title)", {
          count: "exact",
        })
        .eq("seller_id", session.userId)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("business_verifications")
        .select("id, verification_type, status, created_at, listings(title)")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    const rows = listings ?? [];
    totalListings = rows.length;
    activeListings = rows.filter((r) => r.status === "published").length;
    pendingVerification = rows.filter(
      (r) => r.verification_tier === "unverified" || r.status === "pending_review",
    ).length;
    profileViews = rows.reduce((sum, r) => sum + Number(r.profile_views ?? 0), 0);
    buyerInquiries = inquiries ?? 0;
    receivedOffers = offersCount ?? 0;

    for (const o of offerRows ?? []) {
      const title = (o.listings as { title?: string } | null)?.title ?? "Listing";
      activity.push({
        id: `offer-${o.id}`,
        type: "Offer",
        summary: `${formatMoney(Number(o.amount_minor), o.currency_code)} on ${title}`,
        status: o.status,
        createdAt: o.created_at,
      });
    }
    for (const v of verifRows ?? []) {
      const title = (v.listings as { title?: string } | null)?.title ?? "Listing";
      activity.push({
        id: `verif-${v.id}`,
        type: "Verification",
        summary: `${v.verification_type.replaceAll("_", " ")} for ${title}`,
        status: v.status,
        createdAt: v.created_at,
      });
    }
    activity.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  const metrics = [
    { label: "Total listings", value: totalListings },
    { label: "Active listings", value: activeListings },
    { label: "Pending verification", value: pendingVerification },
    { label: "Total profile views", value: profileViews },
    { label: "Buyer inquiries", value: buyerInquiries },
    { label: "Received offers", value: receivedOffers },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Seller Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage listings, verification evidence, buyer access requests, and offers.
          </p>
        </div>
        <Link
          href="/dashboard/seller/listings/new"
          className={buttonVariants({ variant: "primary" })}
        >
          <PlusCircle className="h-4 w-4" />
          New Listing
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardHeader className="pb-2">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {metric.label}
              </p>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold tracking-tight text-navy-900">
                {metric.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          {activity.length === 0 ? (
            <EmptyState
              title="No recent seller activity yet"
              description="Once you connect Supabase, create a draft listing, and receive offers or verification updates, they will appear here."
              action={
                <Link
                  href="/dashboard/seller/listings/new"
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Open 8-step listing wizard
                </Link>
              }
            />
          ) : (
            <TableShell headers={["Type", "Summary", "Status", "Date"]}>
              {activity.slice(0, 8).map((item) => (
                <tr key={item.id}>
                  <td className="px-5 py-3.5 text-xs font-semibold text-brand-700">
                    {item.type}
                  </td>
                  <td className="px-5 py-3.5 text-sm text-navy-900">{item.summary}</td>
                  <td className="px-5 py-3.5">
                    <Badge variant="neutral">{item.status}</Badge>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">
                    {new Date(item.createdAt).toLocaleDateString("en-US")}
                  </td>
                </tr>
              ))}
            </TableShell>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
