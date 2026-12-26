import { Briefcase, Lock } from "lucide-react";
import { DEAL_STAGE_LABELS, formatMoney, type DealStage } from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, TableShell } from "@/components/ui/states";
import {
  AccessAndNdaModal,
  DealStageControls,
} from "@/components/dashboard/buyer-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Acquisitions & NDAs" };

export default async function BuyerAcquisitionsPage() {
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const [{ data: deals }, { data: accessRequests }, { data: ndas }, { data: published }] =
    supabase && session
      ? await Promise.all([
          supabase
            .from("deals")
            .select("id, listing_id, agreed_price_minor, currency_code, stage, created_at, listings(title)")
            .eq("buyer_id", session.userId)
            .order("created_at", { ascending: false }),
          supabase
            .from("access_requests")
            .select("id, listing_id, status, message, created_at, listings(title)")
            .eq("buyer_id", session.userId)
            .order("created_at", { ascending: false }),
          supabase
            .from("nda_acceptances")
            .select("id, listing_id, nda_version, accepted_at, listings(title)")
            .eq("buyer_id", session.userId)
            .order("accepted_at", { ascending: false }),
          supabase
            .from("listings")
            .select("id, title")
            .eq("status", "published")
            .neq("seller_id", session.userId)
            .is("deleted_at", null)
            .limit(10),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const dealRows = deals ?? [];
  const reqRows = accessRequests ?? [];
  const ndaRows = ndas ?? [];
  const firstListing = (published ?? [])[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Acquisitions &amp; Confidential Access
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track accepted deals, NDA records, and confidential data room access.
            BUSINESS-MARKETPLACE does <strong>not</strong> implement escrow or hold funds.
          </p>
        </div>
        {firstListing ? <AccessAndNdaModal listingId={firstListing.id} /> : null}
      </div>

      {/* Active Deals */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Briefcase className="h-4 w-4 text-brand-600" />
            Acquisition tracker ({dealRows.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {dealRows.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="h-5 w-5" />}
              title="No active acquisitions yet"
              description="When a seller accepts your offer (or you accept a counteroffer) with MFA verified, the deal milestone tracker appears here."
            />
          ) : (
            <TableShell headers={["Listing", "Agreed Price", "Stage", "Started", "Progress"]}>
              {dealRows.map((deal) => (
                <tr key={deal.id}>
                  <td className="px-5 py-4 font-medium text-navy-900">
                    {(deal.listings as { title?: string } | null)?.title ?? "Listing"}
                  </td>
                  <td className="px-5 py-4 font-semibold text-navy-900">
                    {formatMoney(Number(deal.agreed_price_minor), deal.currency_code)}
                  </td>
                  <td className="px-5 py-4">
                    <Badge variant={deal.stage === "completed" ? "verified" : "purple"}>
                      {DEAL_STAGE_LABELS[deal.stage as DealStage] ?? deal.stage}
                    </Badge>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-500">
                    {new Date(deal.created_at).toLocaleDateString("en-US")}
                  </td>
                  <td className="px-5 py-4">
                    <DealStageControls
                      dealId={deal.id}
                      currentStage={deal.stage as DealStage}
                    />
                  </td>
                </tr>
              ))}
            </TableShell>
          )}
        </CardContent>
      </Card>

      {/* Access Requests & NDA Records */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-brand-600" />
              Confidential access requests ({reqRows.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {reqRows.length === 0 ? (
              <p className="text-sm text-slate-500">No access requests sent yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {reqRows.map((req) => (
                  <li key={req.id} className="flex items-center justify-between py-3 text-sm">
                    <span className="font-medium text-navy-900">
                      {(req.listings as { title?: string } | null)?.title ?? "Listing"}
                    </span>
                    <Badge variant={req.status === "approved" ? "verified" : "neutral"}>
                      {req.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Signed NDAs (append-only, {ndaRows.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {ndaRows.length === 0 ? (
              <p className="text-sm text-slate-500">No mutual NDAs accepted yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {ndaRows.map((nda) => (
                  <li key={nda.id} className="flex items-center justify-between py-3 text-xs">
                    <div>
                      <p className="font-medium text-navy-900">
                        {(nda.listings as { title?: string } | null)?.title ?? "Listing"}
                      </p>
                      <p className="text-slate-500">{nda.nda_version}</p>
                    </div>
                    <span className="text-slate-500">
                      {new Date(nda.accepted_at).toLocaleDateString("en-US")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
