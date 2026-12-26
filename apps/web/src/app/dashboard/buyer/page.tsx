import Link from "next/link";
import { ArrowRight, Bookmark, Briefcase, Handshake, Lock, MessageSquare } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Buyer Dashboard" };

export default async function BuyerOverviewPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  let savedCount = 0;
  let viewedCount = 0;
  let offersCount = 0;
  let conversationsCount = 0;
  let accessCount = 0;
  let dealsCount = 0;

  if (supabase && session) {
    const [saved, viewed, offers, convs, access, deals] = await Promise.all([
      supabase
        .from("saved_listings")
        .select("listing_id", { count: "exact", head: true })
        .eq("user_id", session.userId),
      supabase
        .from("recently_viewed_listings")
        .select("listing_id", { count: "exact", head: true })
        .eq("user_id", session.userId),
      supabase
        .from("offers")
        .select("id", { count: "exact", head: true })
        .eq("buyer_id", session.userId),
      supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("buyer_id", session.userId),
      supabase
        .from("access_requests")
        .select("id", { count: "exact", head: true })
        .eq("buyer_id", session.userId),
      supabase
        .from("deals")
        .select("id", { count: "exact", head: true })
        .eq("buyer_id", session.userId),
    ]);

    savedCount = saved.count ?? 0;
    viewedCount = viewed.count ?? 0;
    offersCount = offers.count ?? 0;
    conversationsCount = convs.count ?? 0;
    accessCount = access.count ?? 0;
    dealsCount = deals.count ?? 0;
  }

  const metrics = [
    { label: "Saved businesses", value: savedCount, href: "/dashboard/buyer/saved", icon: Bookmark },
    { label: "Recently viewed", value: viewedCount, href: "/dashboard/buyer/saved#recent", icon: Bookmark },
    { label: "NDA / access requests", value: accessCount, href: "/dashboard/buyer/acquisitions", icon: Lock },
    { label: "Conversations", value: conversationsCount, href: "/dashboard/buyer/messages", icon: MessageSquare },
    { label: "Submitted offers", value: offersCount, href: "/dashboard/buyer/offers", icon: Handshake },
    { label: "Acquisitions", value: dealsCount, href: "/dashboard/buyer/acquisitions", icon: Briefcase },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Buyer Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Evaluate saved businesses side-by-side, manage NDAs, message sellers, and track acquisitions.
          </p>
        </div>
        <Link href="/explore" className={buttonVariants({ variant: "primary" })}>
          Explore Businesses
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Link key={metric.label} href={metric.href}>
              <Card className="h-full hover:border-brand-600/40">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    {metric.label}
                  </p>
                  <Icon className="h-4 w-4 text-brand-600" />
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold text-navy-900">{metric.value}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Compare businesses side-by-side</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600">
          <p>
            Select up to <strong>4 listings</strong> on Saved &amp; Compare to inspect
            asking price, revenue, profit, multiple, age, and verification status.
          </p>
          <Link
            href="/dashboard/buyer/saved"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            Open Comparison
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
