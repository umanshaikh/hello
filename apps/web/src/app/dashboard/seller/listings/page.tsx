import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { CATEGORY_LABELS, formatMoney } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, TableShell } from "@/components/ui/states";
import { VerificationBadge } from "@/components/marketplace/listing-card";
import { ListingStatusActions } from "@/components/dashboard/seller-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "My Listings" };

export default async function SellerListingsPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const { data: rows } =
    supabase && session
      ? await supabase
          .from("listings")
          .select(
            "id, title, category, status, verification_tier, asking_price_minor, currency_code, profile_views",
          )
          .eq("seller_id", session.userId)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
      : { data: [] };

  const listings = rows ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            My Listings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Edit drafts, submit for review, pause active listings, or archive old ones.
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

      {listings.length === 0 ? (
        <EmptyState
          title="No listings yet"
          description="Use the 8-step submission wizard to create an anonymous draft listing. Confidential URLs and docs are stored separately."
          action={
            <Link
              href="/dashboard/seller/listings/new"
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              Launch listing wizard
            </Link>
          }
        />
      ) : (
        <TableShell
          headers={["Listing", "Category", "Asking", "Status", "Verification", "Views", "Manage"]}
        >
          {listings.map((item) => (
            <tr key={item.id} className="hover:bg-slate-50/70">
              <td className="px-5 py-4 font-medium text-navy-900">
                <Link
                  href={`/dashboard/seller/listings/${item.id}`}
                  className="hover:text-brand-600"
                >
                  {item.title}
                </Link>
              </td>
              <td className="px-5 py-4 text-slate-600">
                {CATEGORY_LABELS[item.category as keyof typeof CATEGORY_LABELS] ?? item.category}
              </td>
              <td className="px-5 py-4 font-medium text-navy-900">
                {formatMoney(Number(item.asking_price_minor), item.currency_code)}
              </td>
              <td className="px-5 py-4">
                <Badge variant="neutral">{item.status}</Badge>
              </td>
              <td className="px-5 py-4">
                <VerificationBadge tier={item.verification_tier} />
              </td>
              <td className="px-5 py-4 text-slate-600">{item.profile_views}</td>
              <td className="px-5 py-4">
                <ListingStatusActions listingId={item.id} status={item.status} />
              </td>
            </tr>
          ))}
        </TableShell>
      )}
    </div>
  );
}
