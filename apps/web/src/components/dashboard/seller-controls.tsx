"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { VERIFICATION_TYPE_LABELS, VERIFICATION_TYPES } from "@bm/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  deleteDraftListingAction,
  requestVerificationAction,
  respondToOfferAction,
  reviewAccessRequestAction,
  submitCounterOfferAction,
  updateListingStatusAction,
  type SellerActionState,
} from "@/modules/seller/actions";

const INITIAL: SellerActionState = { status: "idle" };

function Feedback({ state }: { state: SellerActionState }) {
  if (state.status === "idle" || !state.message) return null;
  const isErr = state.status === "error";
  return (
    <div
      role="alert"
      className={
        isErr
          ? "mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          : "mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
      }
    >
      {isErr ? <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
      <span>{state.message}</span>
    </div>
  );
}

export function ListingStatusActions({
  listingId,
  status,
}: {
  listingId: string;
  status: string;
}) {
  const [statusState, statusAction, statusPending] = useActionState(
    updateListingStatusAction,
    INITIAL,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteDraftListingAction,
    INITIAL,
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {status === "draft" || status === "changes_requested" || status === "paused" ? (
          <form action={statusAction}>
            <input type="hidden" name="listingId" value={listingId} />
            <input type="hidden" name="targetStatus" value="pending_review" />
            <Button type="submit" size="sm" disabled={statusPending}>
              Submit for review
            </Button>
          </form>
        ) : null}

        {status === "published" ? (
          <form action={statusAction}>
            <input type="hidden" name="listingId" value={listingId} />
            <input type="hidden" name="targetStatus" value="paused" />
            <Button type="submit" variant="secondary" size="sm" disabled={statusPending}>
              Pause listing
            </Button>
          </form>
        ) : null}

        {status === "draft" || status === "paused" || status === "rejected" ? (
          <form action={statusAction}>
            <input type="hidden" name="listingId" value={listingId} />
            <input type="hidden" name="targetStatus" value="archived" />
            <Button type="submit" variant="ghost" size="sm" disabled={statusPending}>
              Archive
            </Button>
          </form>
        ) : null}

        {status === "draft" ? (
          <form action={deleteAction}>
            <input type="hidden" name="listingId" value={listingId} />
            <Button type="submit" variant="danger" size="sm" disabled={deletePending}>
              Delete draft
            </Button>
          </form>
        ) : null}
      </div>
      <Feedback state={statusState} />
      <Feedback state={deleteState} />
    </div>
  );
}

export function AccessRequestReviewControls({
  requestId,
  currentStatus,
}: {
  requestId: string;
  currentStatus: string;
}) {
  const [state, action, pending] = useActionState(
    reviewAccessRequestAction,
    INITIAL,
  );

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {currentStatus !== "approved" ? (
          <form action={action}>
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="decision" value="approved" />
            <Button type="submit" size="sm" disabled={pending}>
              Approve
            </Button>
          </form>
        ) : null}
        {currentStatus === "pending" ? (
          <form action={action}>
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="decision" value="rejected" />
            <Button type="submit" variant="secondary" size="sm" disabled={pending}>
              Reject
            </Button>
          </form>
        ) : null}
        {currentStatus === "approved" ? (
          <form action={action}>
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="decision" value="revoked" />
            <Button type="submit" variant="danger" size="sm" disabled={pending}>
              Revoke
            </Button>
          </form>
        ) : null}
      </div>
      <Feedback state={state} />
    </div>
  );
}

export function OfferResponseControls({
  offerId,
  currencyCode,
  suggestedAmountDollars,
  canRespond,
}: {
  offerId: string;
  currencyCode: string;
  suggestedAmountDollars: number;
  canRespond: boolean;
}) {
  const [respState, respAction, respPending] = useActionState(
    respondToOfferAction,
    INITIAL,
  );
  const [counterOpen, setCounterOpen] = useState(false);
  const [counterState, counterAction, counterPending] = useActionState(
    submitCounterOfferAction,
    INITIAL,
  );

  if (!canRespond) return null;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <form action={respAction}>
          <input type="hidden" name="offerId" value={offerId} />
          <input type="hidden" name="decision" value="accept" />
          <Button type="submit" size="sm" disabled={respPending}>
            Accept (MFA)
          </Button>
        </form>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setCounterOpen(true)}
        >
          Counteroffer
        </Button>
        <form action={respAction}>
          <input type="hidden" name="offerId" value={offerId} />
          <input type="hidden" name="decision" value="decline" />
          <Button type="submit" variant="ghost" size="sm" disabled={respPending}>
            Decline
          </Button>
        </form>
      </div>
      <Feedback state={respState} />

      <Dialog
        open={counterOpen}
        onClose={() => setCounterOpen(false)}
        title="Submit Counteroffer"
        description={`Commercial terms stay immutable once posted. Requires step-up MFA (AAL2). Currency locked to ${currencyCode}.`}
      >
        <form action={counterAction} className="space-y-4">
          <input type="hidden" name="parentOfferId" value={offerId} />
          <div>
            <label htmlFor={`co-amt-${offerId}`} className="mb-1.5 block text-sm font-medium text-navy-900">
              Counter amount ({currencyCode})
            </label>
            <Input
              id={`co-amt-${offerId}`}
              name="amountDollars"
              type="number"
              min={1}
              step="0.01"
              defaultValue={suggestedAmountDollars}
              required
            />
          </div>
          <div>
            <label htmlFor={`co-str-${offerId}`} className="mb-1.5 block text-sm font-medium text-navy-900">
              Deal structure
            </label>
            <Select id={`co-str-${offerId}`} name="structure" defaultValue="all_cash">
              <option value="all_cash">All cash</option>
              <option value="seller_financing">Seller financing</option>
              <option value="earnout">Earnout</option>
              <option value="mixed">Mixed</option>
            </Select>
          </div>
          <div>
            <label htmlFor={`co-terms-${offerId}`} className="mb-1.5 block text-sm font-medium text-navy-900">
              Terms summary
            </label>
            <Textarea
              id={`co-terms-${offerId}`}
              name="termsSummary"
              required
              placeholder="Outline handover window, financing notes, and transition support."
            />
          </div>
          <Feedback state={counterState} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCounterOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={counterPending}>
              {counterPending ? "Submitting..." : "Send Counteroffer"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export function VerificationRequestForm({
  listings,
}: {
  listings: Array<{ id: string; title: string }>;
}) {
  const [state, action, pending] = useActionState(
    requestVerificationAction,
    INITIAL,
  );

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="vr-listing" className="mb-1.5 block text-sm font-medium text-navy-900">
            Listing
          </label>
          <Select id="vr-listing" name="listingId" required disabled={listings.length === 0}>
            {listings.length === 0 ? (
              <option value="">Create a listing first</option>
            ) : (
              listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))
            )}
          </Select>
        </div>
        <div>
          <label htmlFor="vr-type" className="mb-1.5 block text-sm font-medium text-navy-900">
            Verification type
          </label>
          <Select id="vr-type" name="verificationType" defaultValue="document_review">
            {VERIFICATION_TYPES.map((type) => (
              <option key={type} value={type}>
                {VERIFICATION_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="vr-provider" className="mb-1.5 block text-sm font-medium text-navy-900">
            Provider (if applicable)
          </label>
          <Select id="vr-provider" name="provider" defaultValue="manual">
            <option value="stripe">Stripe (Read-only)</option>
            <option value="manual">Manual Document Review</option>
            <option value="razorpay">Razorpay (Under evaluation)</option>
          </Select>
        </div>
      </div>
      <div>
        <label htmlFor="vr-notes" className="mb-1.5 block text-sm font-medium text-navy-900">
          Notes for reviewer
        </label>
        <Textarea
          id="vr-notes"
          name="notes"
          rows={2}
          placeholder="Describe supporting evidence ready for review (never paste secret API keys here)."
        />
      </div>
      <Feedback state={state} />
      <Button type="submit" disabled={pending || listings.length === 0}>
        {pending ? "Submitting..." : "Request Verification Review"}
      </Button>
    </form>
  );
}
