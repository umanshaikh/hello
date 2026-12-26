import { FileCheck2, ShieldCheck } from "lucide-react";
import { VERIFICATION_TYPE_LABELS } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableShell } from "@/components/ui/states";
import { VerificationRequestForm } from "@/components/dashboard/seller-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Verification Center" };

export default async function SellerVerificationPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const [{ data: listings }, { data: verifications }, { data: connections }] =
    supabase && session
      ? await Promise.all([
          supabase
            .from("listings")
            .select("id, title")
            .eq("seller_id", session.userId)
            .is("deleted_at", null),
          supabase
            .from("business_verifications")
            .select("id, listing_id, verification_type, provider, status, created_at, listings(title)")
            .order("created_at", { ascending: false }),
          supabase
            .from("safe_revenue_connections")
            .select("id, listing_id, provider, scope_verified, status, last_synced_at"),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  const listingOptions = listings ?? [];
  const verificationRows = verifications ?? [];
  const connectionRows = connections ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">
          Verification Center
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Request evidence review or plan read-only revenue connections. Connecting
          provider credentials strictly requires step-up MFA (<code>AAL2</code>).
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <Badge variant="purple">Primary</Badge>
            </div>
            <CardTitle className="mt-3 text-base">Stripe (Read-Only)</CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-slate-600">
            First planned revenue connector using restricted read-only keys or
            OAuth and signed webhooks for verified MRR snapshots.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <FileCheck2 className="h-5 w-5 text-sky-600" />
              <Badge variant="info">Primary</Badge>
            </div>
            <CardTitle className="mt-3 text-base">Manual Document Review</CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-slate-600">
            P&amp;L or bank statements are uploaded to our private Cloudflare R2
            bucket, quarantined, and scanned by self-hosted ClamAV before review.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <ShieldCheck className="h-5 w-5 text-slate-400" />
              <Badge variant="neutral">Under Evaluation</Badge>
            </div>
            <CardTitle className="mt-3 text-base">Razorpay (India)</CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-slate-600">
            Under evaluation for Indian businesses to support INR revenue
            verification with strict read-only webhook verification.
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Request verification review</CardTitle>
        </CardHeader>
        <CardContent>
          <VerificationRequestForm listings={listingOptions} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Verification requests</CardTitle>
        </CardHeader>
        <CardContent>
          {verificationRows.length === 0 ? (
            <p className="text-sm text-slate-500">
              No verification requests submitted yet.
            </p>
          ) : (
            <TableShell headers={["Listing", "Type", "Provider", "Status", "Requested"]}>
              {verificationRows.map((row) => (
                <tr key={row.id}>
                  <td className="px-5 py-3.5 font-medium text-navy-900">
                    {(row.listings as { title?: string } | null)?.title ?? "Listing"}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-700">
                    {VERIFICATION_TYPE_LABELS[row.verification_type as keyof typeof VERIFICATION_TYPE_LABELS] ?? row.verification_type}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">
                    {row.provider ?? "—"}
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge variant={row.status === "verified" ? "verified" : "neutral"}>
                      {row.status}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">
                    {new Date(row.created_at).toLocaleDateString("en-US")}
                  </td>
                </tr>
              ))}
            </TableShell>
          )}
        </CardContent>
      </Card>

      {connectionRows.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connected revenue providers (safe metadata)</CardTitle>
          </CardHeader>
          <CardContent>
            <TableShell headers={["Provider", "Scope", "Status", "Last synced"]}>
              {connectionRows.map((conn) => (
                <tr key={conn.id}>
                  <td className="px-5 py-3.5 font-medium text-navy-900 capitalize">
                    {conn.provider}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">
                    {conn.scope_verified}
                  </td>
                  <td className="px-5 py-3.5">
                    <Badge variant={conn.status === "active" ? "verified" : "neutral"}>
                      {conn.status}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-500">
                    {conn.last_synced_at
                      ? new Date(conn.last_synced_at).toLocaleString("en-US")
                      : "Never"}
                  </td>
                </tr>
              ))}
            </TableShell>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
