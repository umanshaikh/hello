import { Badge } from "@/components/ui/badge";
import { EmptyState, TableShell } from "@/components/ui/states";
import { AdminUserStatusControls } from "@/components/admin/admin-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerformAdminAction, getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Admin — Users" };

export default async function AdminUsersPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const { data: users } =
    supabase && session && canPerformAdminAction(session)
      ? await supabase
          .from("profiles")
          .select("id, display_name, country_code, status, created_at, user_roles(role)")
          .order("created_at", { ascending: false })
          .limit(50)
      : { data: [] };

  const rows = users ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">User Management</h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect roles and restrict/restore accounts. Role escalation is blocked server-side and in RLS.
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No user records loaded"
          description="Requires Staging Supabase connection and an admin account authenticated with MFA AAL2."
        />
      ) : (
        <TableShell headers={["User", "Roles", "Status", "Joined", "Controls"]}>
          {rows.map((u) => (
            <tr key={u.id}>
              <td className="px-5 py-3.5">
                <p className="font-medium text-navy-900">{u.display_name}</p>
                <p className="font-mono text-[11px] text-slate-500">{u.id.slice(0, 8)}…</p>
              </td>
              <td className="px-5 py-3.5">
                <div className="flex flex-wrap gap-1">
                  {((u.user_roles ?? []) as Array<{ role: string }>).map((r) => (
                    <Badge key={r.role} variant="purple">{r.role}</Badge>
                  ))}
                </div>
              </td>
              <td className="px-5 py-3.5"><Badge variant="neutral">{u.status}</Badge></td>
              <td className="px-5 py-3.5 text-xs text-slate-500">
                {new Date(u.created_at).toLocaleDateString("en-US")}
              </td>
              <td className="px-5 py-3.5 min-w-[240px]">
                <AdminUserStatusControls userId={u.id} />
              </td>
            </tr>
          ))}
        </TableShell>
      )}
    </div>
  );
}
