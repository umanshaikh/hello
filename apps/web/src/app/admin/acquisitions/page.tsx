import { Briefcase } from "lucide-react";
import { DEAL_STAGE_LABELS, formatMoney, type DealStage } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { EmptyState, TableShell } from "@/components/ui/states";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerformAdminAction, getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Admin — Acquisitions" };

export default async function AdminAcquisitionsPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const { data } =
    supabase && session && canPerformAdminAction(session)
      ? await supabase
          .from("deals")
          .select("id, agreed_price_minor, currency_code, stage, buyer_id, seller_id, created_at, listings(title)")
          .order("created_at", { ascending: false })
          .limit(50)
      : { data: [] };

  const rows = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Acquisition Monitoring</h1>
        <p className="mt-1 text-sm text-slate-600">
          Monitoring only. BUSINESS-MARKETPLACE does <strong>not</strong> provide escrow or hold buyer funds.
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-5 w-5" />}
          title="No deals recorded yet"
          description="Accepted offers transitioning through due diligence and asset transfer appear here for admin visibility."
        />
      ) : (
        <TableShell headers={["Listing", "Agreed Price", "Stage", "Buyer", "Seller", "Created"]}>
          {rows.map((d) => (
            <tr key={d.id}>
              <td className="px-5 py-3.5 font-medium text-navy-900">
                {(d.listings as { title?: string } | null)?.title ?? "Listing"}
              </td>
              <td className="px-5 py-3.5 font-semibold">{formatMoney(Number(d.agreed_price_minor), d.currency_code)}</td>
              <td className="px-5 py-3.5"><Badge variant="purple">{DEAL_STAGE_LABELS[d.stage as DealStage] ?? d.stage}</Badge></td>
              <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{d.buyer_id.slice(0, 8)}…</td>
              <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{d.seller_id.slice(0, 8)}…</td>
              <td className="px-5 py-3.5 text-xs text-slate-500">{new Date(d.created_at).toLocaleDateString("en-US")}</td>
            </tr>
          ))}
        </TableShell>
      )}
    </div>
  );
}
