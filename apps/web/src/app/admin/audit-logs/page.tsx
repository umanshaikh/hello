import { Activity } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState, TableShell } from "@/components/ui/states";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerformAdminAction, getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Admin — Audit Logs" };

export default async function AdminAuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  const params = await searchParams;
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  let rows: Array<{
    id: string;
    actor_id: string | null;
    action: string;
    resource_type: string;
    resource_id: string | null;
    created_at: string;
  }> = [];

  if (supabase && session && canPerformAdminAction(session)) {
    let query = supabase
      .from("audit_logs")
      .select("id, actor_id, action, resource_type, resource_id, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (params.action?.trim()) {
      query = query.ilike("action", `%${params.action.trim()}%`);
    }
    const { data } = await query;
    rows = data ?? [];
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Immutable Audit Logs</h1>
        <p className="mt-1 text-sm text-slate-600">
          Append-only security trail protected by database trigger <code>trg_audit_logs_immutable</code>.
        </p>
      </div>

      <form method="GET" action="/admin/audit-logs" className="flex max-w-md gap-2">
        <Input name="action" defaultValue={params.action ?? ""} placeholder="Filter by action (e.g. offer.accepted)" />
        <Button type="submit" variant="secondary">Filter</Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title="No matching audit events"
          description="Sensitive administrative, verification, NDA, and offer events are recorded here once connected with admin MFA AAL2."
        />
      ) : (
        <TableShell headers={["Timestamp", "Action", "Actor", "Resource", "Resource ID"]}>
          {rows.map((log) => (
            <tr key={log.id}>
              <td className="px-4 py-3 text-xs text-slate-500">{new Date(log.created_at).toLocaleString("en-US")}</td>
              <td className="px-4 py-3"><Badge variant="purple">{log.action}</Badge></td>
              <td className="px-4 py-3 font-mono text-xs text-slate-600">{log.actor_id ? `${log.actor_id.slice(0, 8)}…` : "system"}</td>
              <td className="px-4 py-3 text-xs text-slate-700">{log.resource_type}</td>
              <td className="px-4 py-3 font-mono text-xs text-slate-500">{log.resource_id ? `${log.resource_id.slice(0, 8)}…` : "—"}</td>
            </tr>
          ))}
        </TableShell>
      )}
    </div>
  );
}
