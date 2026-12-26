"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, Lock, Send } from "lucide-react";
import {
  CURRENT_NDA_TEXT,
  CURRENT_NDA_VERSION,
  DEAL_STAGE_LABELS,
  type DealStage,
} from "@bm/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  acceptNdaAction,
  sendMessageAction,
  submitAccessRequestAction,
  submitPurchaseOfferAction,
  toggleSavedListingAction,
  updateDealStageAction,
  withdrawOfferAction,
  type BuyerActionState,
} from "@/modules/buyer/actions";

const INITIAL: BuyerActionState = { status: "idle" };

function Feedback({ state }: { state: BuyerActionState }) {
  if (state.status === "idle" || !state.message) return null;
  const isErr = state.status === "error";
  return (
    <div
      role="alert"
      className={
        isErr
          ? "mt-2.5 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          : "mt-2.5 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
      }
    >
      {isErr ? (
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      )}
      <span>{state.message}</span>
    </div>
  );
}

export function UnsaveListingButton({ listingId }: { listingId: string }) {
  const [state, action, pending] = useActionState(
    toggleSavedListingAction,
    INITIAL,
  );
  return (
    <div>
      <form action={action}>
        <input type="hidden" name="listingId" value={listingId} />
        <input type="hidden" name="mode" value="remove" />
        <Button type="submit" variant="ghost" size="sm" disabled={pending}>
          Remove
        </Button>
      </form>
      <Feedback state={state} />
    </div>
  );
}

export function AccessAndNdaModal({ listingId }: { listingId: string }) {
  const [open, setOpen] = useState(false);
  const [ndaState, ndaAction, ndaPending] = useActionState(acceptNdaAction, INITIAL);
  const [reqState, reqAction, reqPending] = useActionState(
    submitAccessRequestAction,
    INITIAL,
  );

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Lock className="h-3.5 w-3.5" />
        NDA &amp; Access
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Confidential Information & Mutual NDA"
        description={`Template version: ${CURRENT_NDA_VERSION}`}
      >
        <div className="space-y-5">
          <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
            {CURRENT_NDA_TEXT}
          </div>

          <form action={ndaAction} className="space-y-3 border-b border-slate-100 pb-4">
            <input type="hidden" name="listingId" value={listingId} />
            <label className="flex items-start gap-2 text-xs text-navy-900">
              <input
                type="checkbox"
                name="accepted"
                required
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              I agree to the Mutual Non-Disclosure Agreement above.
            </label>
            <Button type="submit" size="sm" disabled={ndaPending}>
              {ndaPending ? "Recording..." : "Accept NDA"}
            </Button>
            <Feedback state={ndaState} />
          </form>

          <form action={reqAction} className="space-y-3">
            <input type="hidden" name="listingId" value={listingId} />
            <Textarea
              name="message"
              rows={2}
              placeholder="Introduce yourself and briefly explain your acquisition interest..."
            />
            <Button type="submit" variant="primary" size="sm" disabled={reqPending}>
              {reqPending ? "Sending..." : "Request Confidential Access"}
            </Button>
            <Feedback state={reqState} />
          </form>
        </div>
      </Dialog>
    </>
  );
}

export function SubmitOfferModal({
  listings,
}: {
  listings: Array<{ id: string; title: string; currencyCode: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(
    submitPurchaseOfferAction,
    INITIAL,
  );

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} disabled={listings.length === 0}>
        New Purchase Offer
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Submit Formal Purchase Offer"
        description="Requires step-up MFA (AAL2). Currency is pinned to the listing currency and commercial terms become immutable once sent."
      >
        <form action={action} className="space-y-4">
          <div>
            <label htmlFor="bo-listing" className="mb-1.5 block text-sm font-medium text-navy-900">
              Target business
            </label>
            <Select id="bo-listing" name="listingId" required>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title} ({l.currencyCode})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="bo-amt" className="mb-1.5 block text-sm font-medium text-navy-900">
                Offer amount
              </label>
              <Input
                id="bo-amt"
                name="amountDollars"
                type="number"
                min={1}
                step="0.01"
                required
                placeholder="100000"
              />
            </div>
            <div>
              <label htmlFor="bo-struct" className="mb-1.5 block text-sm font-medium text-navy-900">
                Structure
              </label>
              <Select id="bo-struct" name="structure" defaultValue="all_cash">
                <option value="all_cash">All cash</option>
                <option value="seller_financing">Seller financing</option>
                <option value="earnout">Earnout</option>
                <option value="mixed">Mixed</option>
              </Select>
            </div>
          </div>
          <div>
            <label htmlFor="bo-terms" className="mb-1.5 block text-sm font-medium text-navy-900">
              Terms summary
            </label>
            <Textarea
              id="bo-terms"
              name="termsSummary"
              required
              placeholder="Due-diligence window, transition training expectations, closing timeline..."
            />
          </div>
          <Feedback state={state} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Submitting..." : "Submit Offer (MFA)"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function WithdrawOfferButton({ offerId }: { offerId: string }) {
  const [state, action, pending] = useActionState(withdrawOfferAction, INITIAL);
  return (
    <div>
      <form action={action}>
        <input type="hidden" name="offerId" value={offerId} />
        <Button type="submit" variant="ghost" size="sm" disabled={pending}>
          Withdraw
        </Button>
      </form>
      <Feedback state={state} />
    </div>
  );
}

export function MessageComposer({ conversationId }: { conversationId: string }) {
  const [state, action, pending] = useActionState(sendMessageAction, INITIAL);
  return (
    <form action={action} className="space-y-2 border-t border-slate-100 pt-4">
      <input type="hidden" name="conversationId" value={conversationId} />
      <div className="flex gap-2">
        <Input
          name="body"
          placeholder="Write a message (plain text, sanitized)..."
          required
          maxLength={4000}
        />
        <Button type="submit" disabled={pending}>
          <Send className="h-4 w-4" />
          Send
        </Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function DealStageControls({
  dealId,
  currentStage,
}: {
  dealId: string;
  currentStage: DealStage;
}) {
  const [state, action, pending] = useActionState(updateDealStageAction, INITIAL);

  const nextOptions: DealStage[] =
    currentStage === "loi_signed"
      ? ["due_diligence", "cancelled"]
      : currentStage === "due_diligence"
        ? ["asset_transfer", "cancelled"]
        : currentStage === "asset_transfer"
          ? ["completed", "disputed"]
          : [];

  if (nextOptions.length === 0) return null;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {nextOptions.map((stage) => (
          <form key={stage} action={action}>
            <input type="hidden" name="dealId" value={dealId} />
            <input type="hidden" name="stage" value={stage} />
            <Button
              type="submit"
              variant={stage === "cancelled" || stage === "disputed" ? "ghost" : "secondary"}
              size="sm"
              disabled={pending}
            >
              Move to {DEAL_STAGE_LABELS[stage]}
            </Button>
          </form>
        ))}
      </div>
      <Feedback state={state} />
    </div>
  );
}
