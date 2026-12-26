import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, TableShell } from "@/components/ui/states";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerformModeratorAction, getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Admin Dashboard" };

export default async function AdminOverviewPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  let users = 0;
  let buyers = 0;
  let sellers = 0;
  let published = 0;
  let pendingReviews = 0;
  let verifRequests = 0;
  let reports = 0;
  let acquisitions = 0;
  let recentLogs: Array<{ id: string; action: string; resource_type: string; created_at: string }> = [];

  if (supabase && session && canPerformModeratorAction(session)) {
    const [u, b, s, p, pr, v, r, a, logs] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("user_roles").select("user_id", { count: "exact", head: true }).eq("role", "buyer"),
      supabase.from("user_roles").select("user_id", { count: "exact", head: true }).eq("role", "seller"),
      supabase.from("listings").select("id", { count: "exact", head: true }).eq("status", "published"),
      supabase.from("listings").select("id", { count: "exact", head: true }).eq("status", "pending_review"),
      supabase.from("business_verifications").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("listing_reports").select("id", { count: "exact", head: true }).eq("status", "open"),
      supabase.from("deals").select("id", { count: "exact", head: true }).in("stage", ["loi_signed", "due_diligence", "asset_transfer"]),
      supabase.from("audit_logs").select("id, action, resource_type, created_at").order("created_at", { ascending: false }).limit(8),
    ]);
    users = u.count ?? 0;
    buyers = b.count ?? 0;
    sellers = s.count ?? 0;
    published = p.count ?? 0;
    pendingReviews = pr.count ?? 0;
    verifRequests = v.count ?? 0;
    reports = r.count ?? 0;
    acquisitions = a.count ?? 0;
    recentLogs = logs.data ?? [];
  }

  const metrics = [
    { label: "Total users", value: users },
    { label: "Active buyers", value: buyers },
    { label: "Active sellers", value: sellers },
    { label: "Published listings", value: published },
    { label: "Pending listing reviews", value: pendingReviews },
    { label: "Verification requests", value: verifRequests },
    { label: "Reported listings", value: reports },
    { label: "Active acquisitions", value: acquisitions },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">
          Admin Control Panel
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Platform oversight, moderation, trust review, and append-only audit activity.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((m) => (
          <Card key={m.label}>
            <CardHeader className="pb-1">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {m.label}
              </p>
            </CardHeader>
            <CardContent className="text-3xl font-bold text-navy-900">
              {m.value}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Recent administrative activity</CardTitle></CardHeader>
        <CardContent>
          {recentLogs.length === 0 ? (
            <EmptyState
              title="No audit events available"
              description="Administrative actions are written to the append-only audit_logs table and displayed here once connected with MFA AAL2."
            />
          ) : (
            <TableShell headers={["Action", "Resource", "Timestamp"]}>
              {recentLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-5 py-3"><Badge variant="purple">{log.action}</Badge></td>
                  <td className="px-5 py-3 text-xs text-slate-700">{log.resource_type}</td>
                  <td className="px-5 py-3 text-xs text-slate-500">
                    {new Date(log.created_at).toLocaleString("en-US")}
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
