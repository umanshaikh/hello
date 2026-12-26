import { ShieldCheck } from "lucide-react";
import { formatMoney } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { EmptyState, TableShell } from "@/components/ui/states";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerformModeratorAction, getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Admin — Revenue Review" };

export default async function AdminRevenueReviewPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const { data: snapshots } =
    supabase && session && canPerformModeratorAction(session)
      ? await supabase
          .from("revenue_snapshots")
          .select("id, period_start, period_end, gross_revenue_minor, refunds_minor, net_revenue_minor, mrr_minor, currency_code, source_tier, anomaly_flags, listings(title)")
          .order("period_start", { ascending: false })
          .limit(50)
      : { data: [] };

  const rows = snapshots ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Revenue Trust Review</h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect synced revenue snapshots and anomaly flags. MRR is computed strictly
          from recurring subscriptions — never lifetime sales divided by 12.
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title="No revenue snapshots to review"
          description="Once Stripe or Razorpay read-only connectors sync data in Staging, discrepancies and anomaly flags appear here."
        />
      ) : (
        <TableShell headers={["Listing", "Period", "Gross", "Refunds", "Net", "MRR", "Source", "Anomalies"]}>
          {rows.map((s) => (
            <tr key={s.id}>
              <td className="px-4 py-3 font-medium text-navy-900">
                {(s.listings as { title?: string } | null)?.title ?? "Listing"}
              </td>
              <td className="px-4 py-3 text-xs text-slate-500">{s.period_start} → {s.period_end}</td>
              <td className="px-4 py-3 text-xs">{formatMoney(Number(s.gross_revenue_minor), s.currency_code)}</td>
              <td className="px-4 py-3 text-xs text-rose-700">{formatMoney(Number(s.refunds_minor), s.currency_code)}</td>
              <td className="px-4 py-3 text-xs font-semibold">{formatMoney(Number(s.net_revenue_minor), s.currency_code)}</td>
              <td className="px-4 py-3 text-xs">{s.mrr_minor !== null ? formatMoney(Number(s.mrr_minor), s.currency_code) : "—"}</td>
              <td className="px-4 py-3"><Badge variant={s.source_tier === "provider_verified" ? "verified" : "warning"}>{s.source_tier}</Badge></td>
              <td className="px-4 py-3 text-xs">{Array.isArray(s.anomaly_flags) ? s.anomaly_flags.length : 0}</td>
            </tr>
          ))}
        </TableShell>
      )}
    </div>
  );
}
