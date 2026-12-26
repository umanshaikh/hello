"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Lock } from "lucide-react";
import { ASSET_CATEGORIES, CATEGORY_LABELS, CURRENCY_CODES } from "@bm/shared";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { createListingDraftAction, type SellerActionState } from "@/modules/seller/actions";

const INITIAL: SellerActionState = { status: "idle" };

export function NewListingForm() {
  const [state, action, pending] = useActionState(createListingDraftAction, INITIAL);

  return (
    <form action={action} className="space-y-8">
      {state.status !== "idle" && state.message ? (
        <div
          role="alert"
          className={
            state.status === "error"
              ? "flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
              : "flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          }
        >
          {state.status === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{state.message}</span>
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-semibold text-navy-900">
          Public listing details
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="nl-title" className="mb-1.5 block text-sm font-medium text-navy-900">
              Headline (can remain anonymous)
            </label>
            <Input
              id="nl-title"
              name="title"
              required
              placeholder="e.g. Profitable B2B Analytics SaaS serving e-commerce teams"
            />
            {state.fieldErrors?.title ? (
              <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.title}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="nl-category" className="mb-1.5 block text-sm font-medium text-navy-900">
              Asset category
            </label>
            <Select id="nl-category" name="category" defaultValue="saas">
              {ASSET_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="nl-age" className="mb-1.5 block text-sm font-medium text-navy-900">
              Business age (months)
            </label>
            <Input id="nl-age" name="businessAgeMonths" type="number" min={0} max={600} defaultValue={12} required />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="nl-tagline" className="mb-1.5 block text-sm font-medium text-navy-900">
              Short summary
            </label>
            <Input
              id="nl-tagline"
              name="tagline"
              required
              placeholder="One-sentence summary buyers see on marketplace cards."
            />
            {state.fieldErrors?.tagline ? (
              <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.tagline}</p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="nl-description" className="mb-1.5 block text-sm font-medium text-navy-900">
              Description
            </label>
            <Textarea
              id="nl-description"
              name="description"
              required
              placeholder="Describe how the product earns revenue, acquisition channels, and weekly maintenance."
            />
            {state.fieldErrors?.description ? (
              <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.description}</p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-semibold text-navy-900">
          Financials (stored as integer minor units)
        </h2>
        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label htmlFor="nl-currency" className="mb-1.5 block text-sm font-medium text-navy-900">
              Currency
            </label>
            <Select id="nl-currency" name="currencyCode" defaultValue="USD">
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="nl-asking" className="mb-1.5 block text-sm font-medium text-navy-900">
              Asking price
            </label>
            <Input id="nl-asking" name="askingPriceDollars" type="number" min={1} step="0.01" required placeholder="150000" />
          </div>
          <div>
            <label htmlFor="nl-mrr" className="mb-1.5 block text-sm font-medium text-navy-900">
              Monthly revenue (optional)
            </label>
            <Input id="nl-mrr" name="mrrDollars" type="number" min={0} step="0.01" placeholder="5000" />
          </div>
          <div>
            <label htmlFor="nl-profit" className="mb-1.5 block text-sm font-medium text-navy-900">
              Monthly profit (optional)
            </label>
            <Input id="nl-profit" name="monthlyProfitDollars" type="number" step="0.01" placeholder="3800" />
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-brand-100 bg-brand-50/40 p-6 space-y-4">
        <div className="flex items-center gap-2 text-navy-900">
          <Lock className="h-4 w-4 text-brand-600" />
          <h2 className="text-base font-semibold">
            Confidential details (stored separately behind RLS &amp; NDA)
          </h2>
        </div>

        <div className="flex flex-wrap gap-6 text-sm text-navy-800">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" name="isConfidential" defaultChecked className="h-4 w-4 rounded border-slate-300 text-brand-600" />
            Hide real domain/name publicly
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" name="ndaRequired" defaultChecked className="h-4 w-4 rounded border-slate-300 text-brand-600" />
            Require NDA before private access
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="nl-bizname" className="mb-1.5 block text-sm font-medium text-navy-900">
              Actual business name
            </label>
            <Input id="nl-bizname" name="businessNamePrivate" placeholder="Kept private until NDA approval" />
          </div>
          <div>
            <label htmlFor="nl-url" className="mb-1.5 block text-sm font-medium text-navy-900">
              Product URL
            </label>
            <Input id="nl-url" name="websiteUrlPrivate" type="url" placeholder="https://example.com" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="nl-reason" className="mb-1.5 block text-sm font-medium text-navy-900">
              Reason for selling
            </label>
            <Textarea id="nl-reason" name="sellerReasonPrivate" placeholder="Shared only with approved buyers." />
          </div>
        </div>
      </section>

      <div className="flex items-center justify-end gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving draft..." : "Save Draft Listing"}
        </Button>
      </div>
    </form>
  );
}
