import { Flag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState, TableShell } from "@/components/ui/states";
import { AdminReportControls } from "@/components/admin/admin-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerformModeratorAction, getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Admin — Reports" };

export default async function AdminReportsPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const { data } =
    supabase && session && canPerformModeratorAction(session)
      ? await supabase
          .from("listing_reports")
          .select("id, reason, details, status, admin_notes, created_at, listings(title)")
          .order("created_at", { ascending: false })
          .limit(50)
      : { data: [] };

  const rows = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Report Management</h1>
        <p className="mt-1 text-sm text-slate-600">
          Investigate fraud, confidentiality, or spam reports. Private admin notes are hidden from reporters via <code>reporter_safe_reports</code>.
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Flag className="h-5 w-5" />}
          title="No reports filed"
          description="Listing and user reports submitted by marketplace members appear here for investigation."
        />
      ) : (
        <TableShell headers={["Target", "Reason", "Details", "Status", "Action"]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-5 py-3.5 font-medium text-navy-900">
                {(r.listings as { title?: string } | null)?.title ?? "User report"}
              </td>
              <td className="px-5 py-3.5"><Badge variant="warning">{r.reason}</Badge></td>
              <td className="max-w-xs px-5 py-3.5 text-xs text-slate-700">{r.details}</td>
              <td className="px-5 py-3.5"><Badge variant="neutral">{r.status}</Badge></td>
              <td className="px-5 py-3.5 min-w-[260px]">
                <AdminReportControls reportId={r.id} />
              </td>
            </tr>
          ))}
        </TableShell>
      )}
    </div>
  );
}
