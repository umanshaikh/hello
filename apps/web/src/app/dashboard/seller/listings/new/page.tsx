import { ListingWizard } from "@/components/dashboard/listing-wizard";

export const metadata = { title: "Create New Listing" };

export default function NewSellerListingPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">
          Business Submission Wizard
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Complete all 8 steps at your own pace. Save a draft anytime —
          confidential fields are stored separately behind RLS and NDA gating.
        </p>
      </div>
      <ListingWizard mode="create" />
    </div>
  );
}
