"use client";

import { useActionState, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Save,
  Send,
  ShieldCheck,
} from "lucide-react";
import {
  ASSET_CATEGORIES,
  CATEGORY_LABELS,
  CURRENCY_CODES,
  formatMoney,
  formatMultiple,
  majorToMinor,
  type AssetCategory,
  type CurrencyCode,
} from "@bm/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  saveListingWizardAction,
  type SellerActionState,
} from "@/modules/seller/actions";

const STEPS = [
  { id: 1, label: "Basics" },
  { id: 2, label: "Story" },
  { id: 3, label: "Financials" },
  { id: 4, label: "Operations" },
  { id: 5, label: "Privacy" },
  { id: 6, label: "Verification" },
  { id: 7, label: "Review" },
  { id: 8, label: "Submit" },
] as const;

export interface ListingWizardInitial {
  listingId?: string;
  title?: string;
  tagline?: string;
  description?: string;
  category?: AssetCategory;
  businessAgeMonths?: number;
  currencyCode?: CurrencyCode;
  askingPriceDollars?: string;
  mrrDollars?: string;
  monthlyProfitDollars?: string;
  growthPercent?: string;
  grossMarginPercent?: string;
  churnPercent?: string;
  activeCustomers?: string;
  monthlyVisitors?: string;
  weeklyHours?: string;
  techStack?: string;
  acquisitionChannels?: string;
  isConfidential?: boolean;
  ndaRequired?: boolean;
  businessNamePrivate?: string;
  websiteUrlPrivate?: string;
  legalEntityPrivate?: string;
  transferAssetsPrivate?: string;
  sellerReasonPrivate?: string;
  verificationPlan?: "self_reported" | "revenue_provider" | "document_review";
  currentStatus?: string;
}

const INITIAL_STATE: SellerActionState = { status: "idle" };

export function ListingWizard({
  initial,
  mode = "create",
}: {
  initial?: ListingWizardInitial;
  mode?: "create" | "edit";
}) {
  const [step, setStep] = useState<number>(1);
  const [intent, setIntent] = useState<"save_draft" | "submit_review">("save_draft");
  const [state, action, pending] = useActionState(
    saveListingWizardAction,
    INITIAL_STATE,
  );

  // Keep controlled values across steps so switching steps preserves every field
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState<AssetCategory>(initial?.category ?? "saas");
  const [ageMonths, setAgeMonths] = useState(String(initial?.businessAgeMonths ?? 12));
  const [tagline, setTagline] = useState(initial?.tagline ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [transferAssets, setTransferAssets] = useState(initial?.transferAssetsPrivate ?? "");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>(
    initial?.currencyCode ?? "USD",
  );
  const [askingPrice, setAskingPrice] = useState(initial?.askingPriceDollars ?? "");
  const [mrr, setMrr] = useState(initial?.mrrDollars ?? "");
  const [profit, setProfit] = useState(initial?.monthlyProfitDollars ?? "");
  const [growthPercent, setGrowthPercent] = useState(initial?.growthPercent ?? "");
  const [grossMarginPercent, setGrossMarginPercent] = useState(
    initial?.grossMarginPercent ?? "",
  );
  const [churnPercent, setChurnPercent] = useState(initial?.churnPercent ?? "");
  const [activeCustomers, setActiveCustomers] = useState(initial?.activeCustomers ?? "");
  const [monthlyVisitors, setMonthlyVisitors] = useState(initial?.monthlyVisitors ?? "");
  const [weeklyHours, setWeeklyHours] = useState(initial?.weeklyHours ?? "");
  const [techStack, setTechStack] = useState(initial?.techStack ?? "");
  const [channels, setChannels] = useState(initial?.acquisitionChannels ?? "");
  const [isConfidential, setIsConfidential] = useState(initial?.isConfidential ?? true);
  const [ndaRequired, setNdaRequired] = useState(initial?.ndaRequired ?? true);
  const [businessNamePrivate, setBusinessNamePrivate] = useState(
    initial?.businessNamePrivate ?? "",
  );
  const [websiteUrlPrivate, setWebsiteUrlPrivate] = useState(
    initial?.websiteUrlPrivate ?? "",
  );
  const [legalEntityPrivate, setLegalEntityPrivate] = useState(
    initial?.legalEntityPrivate ?? "",
  );
  const [sellerReasonPrivate, setSellerReasonPrivate] = useState(
    initial?.sellerReasonPrivate ?? "",
  );
  const [verificationPlan, setVerificationPlan] = useState<
    "self_reported" | "revenue_provider" | "document_review"
  >(initial?.verificationPlan ?? "self_reported");

  const askingMinor = Number(askingPrice) > 0 ? majorToMinor(Number(askingPrice)) : 0;
  const profitMinor =
    profit.trim() !== "" && Number.isFinite(Number(profit))
      ? majorToMinor(Number(profit))
      : null;
  const multiple = askingMinor > 0 ? formatMultiple(askingMinor, profitMinor) : null;

  const checklist = [
    { label: "Headline (5+ chars)", ok: title.trim().length >= 5 },
    { label: "Short summary (10+ chars)", ok: tagline.trim().length >= 10 },
    { label: "Detailed description (40+ chars)", ok: description.trim().length >= 40 },
    { label: "Positive asking price", ok: askingMinor > 0 },
    { label: "Confidentiality settings reviewed", ok: true },
  ];

  const canSubmit = checklist.every((c) => c.ok);

  return (
    <form action={action} className="space-y-6">
      {/* Hidden synchronized payload so every step persists on save/submit */}
      {initial?.listingId ? (
        <input type="hidden" name="listingId" value={initial.listingId} />
      ) : null}
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="title" value={title} />
      <input type="hidden" name="category" value={category} />
      <input type="hidden" name="businessAgeMonths" value={ageMonths} />
      <input type="hidden" name="tagline" value={tagline} />
      <input type="hidden" name="description" value={description} />
      <input type="hidden" name="transferAssetsPrivate" value={transferAssets} />
      <input type="hidden" name="currencyCode" value={currencyCode} />
      <input type="hidden" name="askingPriceDollars" value={askingPrice} />
      <input type="hidden" name="mrrDollars" value={mrr} />
      <input type="hidden" name="monthlyProfitDollars" value={profit} />
      <input type="hidden" name="growthPercent" value={growthPercent} />
      <input type="hidden" name="grossMarginPercent" value={grossMarginPercent} />
      <input type="hidden" name="churnPercent" value={churnPercent} />
      <input type="hidden" name="activeCustomers" value={activeCustomers} />
      <input type="hidden" name="monthlyVisitors" value={monthlyVisitors} />
      <input type="hidden" name="weeklyHours" value={weeklyHours} />
      <input type="hidden" name="techStack" value={techStack} />
      <input type="hidden" name="acquisitionChannels" value={channels} />
      {isConfidential ? <input type="hidden" name="isConfidential" value="on" /> : null}
      {ndaRequired ? <input type="hidden" name="ndaRequired" value="on" /> : null}
      <input type="hidden" name="businessNamePrivate" value={businessNamePrivate} />
      <input type="hidden" name="websiteUrlPrivate" value={websiteUrlPrivate} />
      <input type="hidden" name="legalEntityPrivate" value={legalEntityPrivate} />
      <input type="hidden" name="sellerReasonPrivate" value={sellerReasonPrivate} />
      <input type="hidden" name="verificationPlan" value={verificationPlan} />

      {/* 8-Step Progress Bar */}
      <nav aria-label="Listing wizard steps" className="overflow-x-auto pb-1">
        <ol className="flex min-w-max items-center gap-2">
          {STEPS.map((item) => {
            const active = item.id === step;
            const done = item.id < step;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setStep(item.id)}
                  className={
                    active
                      ? "inline-flex items-center gap-2 rounded-full border border-brand-600 bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                      : done
                        ? "inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-700"
                        : "inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  }
                >
                  {done ? <Check className="h-3 w-3" /> : <span>{item.id}</span>}
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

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

      {/* Step Content */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
        <div className="mb-5 flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
              Step {step} of 8
            </p>
            <h2 className="text-lg font-semibold text-navy-900">
              {STEPS[step - 1]?.label}
            </h2>
          </div>
          <Badge variant="neutral">
            {mode === "edit" ? initial?.currentStatus ?? "draft" : "New draft"}
          </Badge>
        </div>

        {step === 1 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="wz-title" className="mb-1.5 block text-sm font-medium text-navy-900">
                Public headline (anonymous allowed)
              </label>
              <Input
                id="wz-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Profitable B2B Invoice Automation SaaS"
              />
              {state.fieldErrors?.title ? (
                <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.title}</p>
              ) : null}
            </div>
            <div>
              <label htmlFor="wz-cat" className="mb-1.5 block text-sm font-medium text-navy-900">
                Asset category
              </label>
              <Select
                id="wz-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as AssetCategory)}
              >
                {ASSET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="wz-age" className="mb-1.5 block text-sm font-medium text-navy-900">
                Business age (months)
              </label>
              <Input
                id="wz-age"
                type="number"
                min={0}
                max={600}
                value={ageMonths}
                onChange={(e) => setAgeMonths(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="wz-tagline" className="mb-1.5 block text-sm font-medium text-navy-900">
                One-sentence summary
              </label>
              <Input
                id="wz-tagline"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Short summary shown on marketplace cards."
              />
              {state.fieldErrors?.tagline ? (
                <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.tagline}</p>
              ) : null}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="wz-desc" className="mb-1.5 block text-sm font-medium text-navy-900">
                Business overview (min 40 characters)
              </label>
              <Textarea
                id="wz-desc"
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain your customers, revenue model, competitive edge, and growth opportunities."
              />
              {state.fieldErrors?.description ? (
                <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.description}</p>
              ) : null}
            </div>
            <div>
              <label htmlFor="wz-assets" className="mb-1.5 block text-sm font-medium text-navy-900">
                Assets included in transfer (stored privately behind NDA)
              </label>
              <Textarea
                id="wz-assets"
                rows={3}
                value={transferAssets}
                onChange={(e) => setTransferAssets(e.target.value)}
                placeholder="Domains, GitHub repositories, brand assets, supplier contacts, documentation..."
              />
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="wz-curr" className="mb-1.5 block text-sm font-medium text-navy-900">
                Currency
              </label>
              <Select
                id="wz-curr"
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}
              >
                {CURRENCY_CODES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="wz-ask" className="mb-1.5 block text-sm font-medium text-navy-900">
                Asking price
              </label>
              <Input
                id="wz-ask"
                type="number"
                min={1}
                step="0.01"
                value={askingPrice}
                onChange={(e) => setAskingPrice(e.target.value)}
                placeholder="150000"
              />
              {state.fieldErrors?.askingPriceMinor ? (
                <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.askingPriceMinor}</p>
              ) : null}
            </div>
            <div>
              <label htmlFor="wz-mrr" className="mb-1.5 block text-sm font-medium text-navy-900">
                Monthly revenue
              </label>
              <Input
                id="wz-mrr"
                type="number"
                min={0}
                step="0.01"
                value={mrr}
                onChange={(e) => setMrr(e.target.value)}
                placeholder="5000"
              />
            </div>
            <div>
              <label htmlFor="wz-profit" className="mb-1.5 block text-sm font-medium text-navy-900">
                Monthly net profit
              </label>
              <Input
                id="wz-profit"
                type="number"
                step="0.01"
                value={profit}
                onChange={(e) => setProfit(e.target.value)}
                placeholder="3800"
              />
            </div>
            <div>
              <label htmlFor="wz-growth" className="mb-1.5 block text-sm font-medium text-navy-900">
                Monthly growth (%)
              </label>
              <Input
                id="wz-growth"
                type="number"
                step="0.1"
                value={growthPercent}
                onChange={(e) => setGrowthPercent(e.target.value)}
                placeholder="12.5"
              />
            </div>
            <div>
              <label htmlFor="wz-margin" className="mb-1.5 block text-sm font-medium text-navy-900">
                Gross margin (%)
              </label>
              <Input
                id="wz-margin"
                type="number"
                step="0.1"
                value={grossMarginPercent}
                onChange={(e) => setGrossMarginPercent(e.target.value)}
                placeholder="85"
              />
            </div>
            <p className="sm:col-span-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              All monetary values are converted to integer minor units before saving.
              Figures entered here are stored as <strong>seller reported</strong> until verified.
              {multiple ? ` Implied asking multiple: ${multiple} annual profit.` : ""}
            </p>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="wz-tech" className="mb-1.5 block text-sm font-medium text-navy-900">
                Tech stack / platform
              </label>
              <Input
                id="wz-tech"
                value={techStack}
                onChange={(e) => setTechStack(e.target.value)}
                placeholder="Next.js, PostgreSQL, Stripe"
              />
            </div>
            <div>
              <label htmlFor="wz-chan" className="mb-1.5 block text-sm font-medium text-navy-900">
                Primary acquisition channels
              </label>
              <Input
                id="wz-chan"
                value={channels}
                onChange={(e) => setChannels(e.target.value)}
                placeholder="Organic SEO, referrals, content"
              />
            </div>
            <div>
              <label htmlFor="wz-hours" className="mb-1.5 block text-sm font-medium text-navy-900">
                Weekly maintenance hours
              </label>
              <Input
                id="wz-hours"
                type="number"
                min={0}
                max={168}
                value={weeklyHours}
                onChange={(e) => setWeeklyHours(e.target.value)}
                placeholder="8"
              />
            </div>
            <div>
              <label htmlFor="wz-churn" className="mb-1.5 block text-sm font-medium text-navy-900">
                Monthly churn (%)
              </label>
              <Input
                id="wz-churn"
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={churnPercent}
                onChange={(e) => setChurnPercent(e.target.value)}
                placeholder="3.2"
              />
            </div>
            <div>
              <label htmlFor="wz-cust" className="mb-1.5 block text-sm font-medium text-navy-900">
                Active paying customers
              </label>
              <Input
                id="wz-cust"
                type="number"
                min={0}
                value={activeCustomers}
                onChange={(e) => setActiveCustomers(e.target.value)}
                placeholder="140"
              />
            </div>
            <div>
              <label htmlFor="wz-vis" className="mb-1.5 block text-sm font-medium text-navy-900">
                Monthly visitors
              </label>
              <Input
                id="wz-vis"
                type="number"
                min={0}
                value={monthlyVisitors}
                onChange={(e) => setMonthlyVisitors(e.target.value)}
                placeholder="25000"
              />
            </div>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-brand-100 bg-brand-50 p-3.5 text-xs text-brand-900">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <span>
                Confidential fields are written to <code>listing_private_details</code>,
                physically separated from public queries and protected by PostgreSQL RLS + NDA gating.
              </span>
            </div>

            <div className="flex flex-wrap gap-6 text-sm text-navy-900">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isConfidential}
                  onChange={(e) => setIsConfidential(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                Keep listing anonymous publicly
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={ndaRequired}
                  onChange={(e) => setNdaRequired(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                Require mutual NDA before private access
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="wz-bname" className="mb-1.5 block text-sm font-medium text-navy-900">
                  Actual business name
                </label>
                <Input
                  id="wz-bname"
                  value={businessNamePrivate}
                  onChange={(e) => setBusinessNamePrivate(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="wz-url" className="mb-1.5 block text-sm font-medium text-navy-900">
                  Website / App Store URL
                </label>
                <Input
                  id="wz-url"
                  type="url"
                  value={websiteUrlPrivate}
                  onChange={(e) => setWebsiteUrlPrivate(e.target.value)}
                  placeholder="https://example.com"
                />
                {state.fieldErrors?.websiteUrlPrivate ? (
                  <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.websiteUrlPrivate}</p>
                ) : null}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="wz-legal" className="mb-1.5 block text-sm font-medium text-navy-900">
                  Legal entity name (optional)
                </label>
                <Input
                  id="wz-legal"
                  value={legalEntityPrivate}
                  onChange={(e) => setLegalEntityPrivate(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="wz-reason" className="mb-1.5 block text-sm font-medium text-navy-900">
                  Reason for selling
                </label>
                <Textarea
                  id="wz-reason"
                  rows={3}
                  value={sellerReasonPrivate}
                  onChange={(e) => setSellerReasonPrivate(e.target.value)}
                />
              </div>
            </div>
          </div>
        ) : null}

        {step === 6 ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Sellers cannot assign their own verified badge. All new listings start as{" "}
                <strong>unverified</strong> until platform review or read-only API sync completes.
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              {[
                {
                  id: "revenue_provider",
                  title: "Stripe API (Recommended)",
                  desc: "Plan read-only API verification after MFA AAL2 setup. Razorpay under evaluation for India.",
                },
                {
                  id: "document_review",
                  title: "Manual Document Review",
                  desc: "Submit P&L/bank statements later to our private ClamAV-scanned R2 data room.",
                },
                {
                  id: "self_reported",
                  title: "Start Seller Reported",
                  desc: "Publish with clear seller-reported labeling and verify anytime later.",
                },
              ].map((option) => {
                const selected = verificationPlan === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() =>
                      setVerificationPlan(
                        option.id as "self_reported" | "revenue_provider" | "document_review",
                      )
                    }
                    className={
                      selected
                        ? "rounded-xl border-2 border-brand-600 bg-brand-50/60 p-4 text-left"
                        : "rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-slate-300"
                    }
                  >
                    <p className="text-sm font-semibold text-navy-900">{option.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{option.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {step === 7 ? (
          <div className="space-y-5">
            <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-5 sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-500">Headline</p>
                <p className="mt-0.5 text-sm font-semibold text-navy-900">
                  {title || "Not entered yet"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Category &amp; Privacy</p>
                <p className="mt-0.5 text-sm font-medium text-navy-900">
                  {CATEGORY_LABELS[category]} · {isConfidential ? "Anonymous" : "Named"} ·{" "}
                  {ndaRequired ? "NDA required" : "No NDA"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Asking Price</p>
                <p className="mt-0.5 text-sm font-bold text-navy-900">
                  {askingMinor > 0 ? formatMoney(askingMinor, currencyCode) : "Not entered"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Implied Multiple &amp; Verification</p>
                <p className="mt-0.5 text-sm font-medium text-navy-900">
                  {multiple ? `${multiple} annual profit` : "N/A"} · Starts unverified
                </p>
              </div>
            </div>

            <ul className="space-y-2">
              {checklist.map((item) => (
                <li key={item.label} className="flex items-center gap-2 text-sm">
                  <span
                    className={
                      item.ok
                        ? "inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"
                        : "inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-100 text-amber-700"
                    }
                  >
                    {item.ok ? <Check className="h-3 w-3" /> : "!"}
                  </span>
                  <span className={item.ok ? "text-navy-900" : "text-slate-600"}>
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {step === 8 ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-slate-700">
              Choose whether to save this listing as a private{" "}
              <strong>draft</strong> (visible only to you) or submit it to the
              moderator review queue. Submitting never marks revenue as verified.
            </p>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              Reminder: BUSINESS-MARKETPLACE does not provide escrow or hold funds.
              All ownership and verification fields are protected by PostgreSQL RLS.
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                type="submit"
                variant="secondary"
                size="lg"
                disabled={pending}
                onClick={() => setIntent("save_draft")}
              >
                <Save className="h-4 w-4" />
                {pending && intent === "save_draft" ? "Saving..." : "Save as Draft"}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={pending || !canSubmit}
                onClick={() => setIntent("submit_review")}
              >
                <Send className="h-4 w-4" />
                {pending && intent === "submit_review"
                  ? "Submitting..."
                  : "Submit for Review"}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Step Navigation Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="secondary"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
        >
          <ChevronLeft className="h-4 w-4" />
          Previous
        </Button>

        <div className="flex items-center gap-2">
          {step < 8 ? (
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => setIntent("save_draft")}
            >
              <Save className="h-4 w-4" />
              Save draft
            </Button>
          ) : null}
          {step < 8 ? (
            <Button
              type="button"
              onClick={() => setStep((s) => Math.min(8, s + 1))}
            >
              Next step
              <ChevronRight className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
      </div>
    </form>
  );
}
