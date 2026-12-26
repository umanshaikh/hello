import { VERIFICATION_TYPE_LABELS } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { EmptyState, TableShell } from "@/components/ui/states";
import { AdminVerificationControls } from "@/components/admin/admin-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { canPerformModeratorAction, getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Admin — Verifications" };

export default async function AdminVerificationsPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const { data } =
    supabase && session && canPerformModeratorAction(session)
      ? await supabase
          .from("business_verifications")
          .select("id, verification_type, provider, status, reviewer_notes, created_at, listings(title)")
          .order("created_at", { ascending: false })
          .limit(50)
      : { data: [] };

  const rows = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Verification Review Center</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review ownership, identity, and revenue evidence. Verification badges are{" "}
          <strong>never sold</strong> and require documented proof.
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No verification requests pending"
          description="Pending ownership, identity, and revenue review requests will appear here with reviewer timestamp and audit tracking."
        />
      ) : (
        <TableShell headers={["Listing", "Type", "Provider", "Status", "Decision"]}>
          {rows.map((v) => (
            <tr key={v.id}>
              <td className="px-5 py-3.5 font-medium text-navy-900">
                {(v.listings as { title?: string } | null)?.title ?? "Listing"}
              </td>
              <td className="px-5 py-3.5 text-xs">
                {VERIFICATION_TYPE_LABELS[v.verification_type as keyof typeof VERIFICATION_TYPE_LABELS] ?? v.verification_type}
              </td>
              <td className="px-5 py-3.5 text-xs text-slate-600">{v.provider ?? "—"}</td>
              <td className="px-5 py-3.5"><Badge variant="neutral">{v.status}</Badge></td>
              <td className="px-5 py-3.5 min-w-[260px]">
                <AdminVerificationControls verificationId={v.id} />
              </td>
            </tr>
          ))}
        </TableShell>
      )}
    </div>
  );
}
