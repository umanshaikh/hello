import { Handshake, ShieldCheck } from "lucide-react";
import { formatMoney, minorToMajor } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { EmptyState, TableShell } from "@/components/ui/states";
import { OfferResponseControls } from "@/components/dashboard/seller-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Received Offers" };

export default async function SellerOffersPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const { data: offers } =
    supabase && session
      ? await supabase
          .from("offers")
          .select(
            "id, listing_id, buyer_id, parent_offer_id, amount_minor, currency_code, structure, terms_summary, status, created_at, listings(title)",
          )
          .eq("seller_id", session.userId)
          .order("created_at", { ascending: false })
      : { data: [] };

  const rows = offers ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">
          Received Offers &amp; Counteroffers
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Commercial terms are immutable once submitted. Respond with a formal
          counteroffer, accept, or decline. No escrow or fund custody occurs in-platform.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-brand-100 bg-brand-50 p-4 text-xs text-brand-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <span>
          <strong>MFA required:</strong> Accepting or countering formal offers
          requires step-up MFA verification (<code>AAL2</code>).
        </span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Handshake className="h-5 w-5" />}
          title="No offers received yet"
          description="Formal buyer offers submitted on your published listings will appear here with full counteroffer history."
        />
      ) : (
        <TableShell headers={["Listing", "Offer", "Structure", "Terms", "Status", "Actions"]}>
          {rows.map((offer) => {
            const listingTitle =
              (offer.listings as { title?: string } | null)?.title ?? "Listing";
            const actionable =
              offer.status === "submitted" || offer.status === "countered";
            return (
              <tr key={offer.id}>
                <td className="px-5 py-4 text-sm font-medium text-navy-900">
                  {listingTitle}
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
                <td className="px-5 py-4 text-xs text-slate-600 max-w-xs">
                  {offer.terms_summary}
                </td>
                <td className="px-5 py-4">
                  <Badge
                    variant={
                      offer.status === "accepted"
                        ? "verified"
                        : offer.status === "declined"
                          ? "danger"
                          : "purple"
                    }
                  >
                    {offer.status}
                  </Badge>
                </td>
                <td className="px-5 py-4">
                  <OfferResponseControls
                    offerId={offer.id}
                    currencyCode={offer.currency_code}
                    suggestedAmountDollars={minorToMajor(Number(offer.amount_minor))}
                    canRespond={actionable}
                  />
                </td>
              </tr>
            );
          })}
        </TableShell>
      )}
    </div>
  );
}
