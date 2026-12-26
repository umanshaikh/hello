"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  adminDecideVerificationAction,
  adminModerateListingAction,
  adminResolveReportAction,
  adminUpdateUserStatusAction,
  type AdminActionState,
} from "@/modules/admin/actions";

const INITIAL: AdminActionState = { status: "idle" };

function Feedback({ state }: { state: AdminActionState }) {
  if (state.status === "idle" || !state.message) return null;
  const isErr = state.status === "error";
  return (
    <div
      role="alert"
      className={
        isErr
          ? "mt-2 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-800"
          : "mt-2 flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800"
      }
    >
      {isErr ? <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />}
      <span>{state.message}</span>
    </div>
  );
}

export function AdminUserStatusControls({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState(adminUpdateUserStatusAction, INITIAL);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="userId" value={userId} />
      <Input name="reason" placeholder="Audit reason (required)" required className="h-8 text-xs" />
      <div className="flex flex-wrap gap-1.5">
        <Button type="submit" name="status" value="active" variant="secondary" size="sm" disabled={pending}>Restore</Button>
        <Button type="submit" name="status" value="restricted" variant="ghost" size="sm" disabled={pending}>Restrict</Button>
        <Button type="submit" name="status" value="suspended" variant="danger" size="sm" disabled={pending}>Suspend</Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function AdminListingModerationControls({ listingId }: { listingId: string }) {
  const [state, action, pending] = useActionState(adminModerateListingAction, INITIAL);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="listingId" value={listingId} />
      <Input name="note" placeholder="Moderation note (optional)" className="h-8 text-xs" />
      <div className="flex flex-wrap gap-1.5">
        <Button type="submit" name="decision" value="published" size="sm" disabled={pending}>Approve</Button>
        <Button type="submit" name="decision" value="changes_requested" variant="secondary" size="sm" disabled={pending}>Request Info</Button>
        <Button type="submit" name="decision" value="rejected" variant="danger" size="sm" disabled={pending}>Reject</Button>
        <Button type="submit" name="decision" value="paused" variant="ghost" size="sm" disabled={pending}>Suspend</Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function AdminVerificationControls({ verificationId }: { verificationId: string }) {
  const [state, action, pending] = useActionState(adminDecideVerificationAction, INITIAL);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="verificationId" value={verificationId} />
      <Input name="notes" placeholder="Evidence review notes (required)" required className="h-8 text-xs" />
      <div className="flex flex-wrap gap-1.5">
        <Button type="submit" name="decision" value="verified" size="sm" disabled={pending}>Verify</Button>
        <Button type="submit" name="decision" value="in_review" variant="secondary" size="sm" disabled={pending}>In Review</Button>
        <Button type="submit" name="decision" value="rejected" variant="danger" size="sm" disabled={pending}>Reject</Button>
        <Button type="submit" name="decision" value="revoked" variant="ghost" size="sm" disabled={pending}>Revoke</Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function AdminReportControls({ reportId }: { reportId: string }) {
  const [state, action, pending] = useActionState(adminResolveReportAction, INITIAL);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="reportId" value={reportId} />
      <Input name="adminNotes" placeholder="Private admin note" className="h-8 text-xs" />
      <Input name="resolutionNote" placeholder="Resolution summary" className="h-8 text-xs" />
      <div className="flex flex-wrap gap-1.5">
        <Button type="submit" name="status" value="investigating" variant="secondary" size="sm" disabled={pending}>Investigate</Button>
        <Button type="submit" name="status" value="resolved" size="sm" disabled={pending}>Resolve</Button>
        <Button type="submit" name="status" value="dismissed" variant="ghost" size="sm" disabled={pending}>Dismiss</Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
