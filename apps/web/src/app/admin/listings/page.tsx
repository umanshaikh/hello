import { formatMoney } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { EmptyState, TableShell } from "@/components/ui/states";
import { AdminListingModerationControls } from "@/components/admin/admin-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerformModeratorAction, getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Admin — Listings" };

export default async function AdminListingsPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const { data: listings } =
    supabase && session && canPerformModeratorAction(session)
      ? await supabase
          .from("listings")
          .select("id, title, category, status, verification_tier, asking_price_minor, currency_code")
          .is("deleted_at", null)
          .order("updated_at", { ascending: false })
          .limit(50)
      : { data: [] };

  const rows = listings ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Listing Moderation</h1>
        <p className="mt-1 text-sm text-slate-600">
          Approve, request revisions, reject, or suspend submitted listings. Every decision is audited.
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Moderation queue is empty"
          description="Submitted listings awaiting moderator review appear here once Supabase is configured."
        />
      ) : (
        <TableShell headers={["Listing", "Asking", "Status", "Verification", "Decision"]}>
          {rows.map((l) => (
            <tr key={l.id}>
              <td className="px-5 py-3.5 font-medium text-navy-900">{l.title}</td>
              <td className="px-5 py-3.5 text-sm">{formatMoney(Number(l.asking_price_minor), l.currency_code)}</td>
              <td className="px-5 py-3.5"><Badge variant="neutral">{l.status}</Badge></td>
              <td className="px-5 py-3.5"><Badge variant="info">{l.verification_tier}</Badge></td>
              <td className="px-5 py-3.5 min-w-[260px]">
                <AdminListingModerationControls listingId={l.id} />
              </td>
            </tr>
          ))}
        </TableShell>
      )}
    </div>
  );
}
