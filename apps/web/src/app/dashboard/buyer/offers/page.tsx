import { Handshake, ShieldCheck } from "lucide-react";
import { formatMoney, minorToMajor } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { EmptyState, TableShell } from "@/components/ui/states";
import {
  SubmitOfferModal,
  WithdrawOfferButton,
} from "@/components/dashboard/buyer-controls";
import { OfferResponseControls } from "@/components/dashboard/seller-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Buyer Offers" };

export default async function BuyerOffersPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const [{ data: offers }, { data: publishedListings }] =
    supabase && session
      ? await Promise.all([
          supabase
            .from("offers")
            .select(
              "id, listing_id, parent_offer_id, amount_minor, currency_code, structure, terms_summary, status, created_at, listings(title)",
            )
            .eq("buyer_id", session.userId)
            .order("created_at", { ascending: false }),
          supabase
            .from("listings")
            .select("id, title, currency_code")
            .eq("status", "published")
            .neq("seller_id", session.userId)
            .is("deleted_at", null)
            .limit(50),
        ])
      : [{ data: [] }, { data: [] }];

  const rows = offers ?? [];
  const listingOptions = (publishedListings ?? []).map((l) => ({
    id: l.id,
    title: l.title,
    currencyCode: l.currency_code,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Purchase Offers &amp; Counteroffers
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit formal offers, respond to seller counteroffers, or withdraw open offers.
          </p>
        </div>
        <SubmitOfferModal listings={listingOptions} />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-brand-100 bg-brand-50 p-4 text-xs text-brand-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <span>
          <strong>MFA required (AAL2):</strong> Submitting, countering, or accepting
          formal offers requires step-up MFA. Commercial terms are immutable once sent.
          No escrow is performed inside the platform.
        </span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Handshake className="h-5 w-5" />}
          title="No offers submitted yet"
          description="Published listings available to your signed-in account can receive formal purchase offers directly from here."
        />
      ) : (
        <TableShell headers={["Listing", "Amount", "Structure", "Terms", "Status", "Actions"]}>
          {rows.map((offer) => {
            const title =
              (offer.listings as { title?: string } | null)?.title ?? "Listing";
            const isCounter = offer.status === "countered";
            const isSubmitted = offer.status === "submitted";
            return (
              <tr key={offer.id}>
                <td className="px-5 py-4 text-sm font-medium text-navy-900">
                  {title}
                  {offer.parent_offer_id ? (
                    <span className="ml-2 text-xs font-normal text-slate-500">
                      (counter)
                    </span>
                  ) : null}
                </td>
                <td className="px-5 py-4 font-semibold text-navy-900">
                  {formatMoney(Number(offer.amount_minor), offer.currency_code)}
                </td>
                <td className="px-5 py-4 text-xs text-slate-600">
                  {offer.structure.replaceAll("_", " ")}
                </td>
                <td className="max-w-xs px-5 py-4 text-xs text-slate-600">
                  {offer.terms_summary}
                </td>
                <td className="px-5 py-4">
                  <Badge
                    variant={
                      offer.status === "accepted"
                        ? "verified"
                        : offer.status === "declined" || offer.status === "withdrawn"
                          ? "danger"
                          : "purple"
                    }
                  >
                    {offer.status}
                  </Badge>
                </td>
                <td className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {isCounter ? (
                      <OfferResponseControls
                        offerId={offer.id}
                        currencyCode={offer.currency_code}
                        suggestedAmountDollars={minorToMajor(Number(offer.amount_minor))}
                        canRespond
                      />
                    ) : null}
                    {isSubmitted || isCounter ? (
                      <WithdrawOfferButton offerId={offer.id} />
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </TableShell>
      )}
    </div>
  );
}
