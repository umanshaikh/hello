import { Filter } from "lucide-react";
import Link from "next/link";
import { ASSET_CATEGORIES, CATEGORY_LABELS } from "@bm/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

export function ExploreFilters({
  values,
  fixedCategory,
  basePath = "/explore",
}: {
  values: {
    q?: string;
    category?: string;
    verification?: string;
    minPriceDollars?: string;
    maxPriceDollars?: string;
    minMrrDollars?: string;
    minProfitDollars?: string;
    sort?: string;
  };
  fixedCategory?: string;
  basePath?: string;
}) {
  return (
    <form
      action={basePath}
      method="GET"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-navy-900">
          <Filter className="h-4 w-4 text-brand-600" />
          Filter Listings
        </span>
        <Link
          href={basePath}
          className="text-xs font-medium text-brand-600 hover:text-brand-700"
        >
          Reset
        </Link>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="filter-q"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Keyword
          </label>
          <Input
            id="filter-q"
            name="q"
            type="search"
            defaultValue={values.q ?? ""}
            placeholder="e.g. billing, SEO, iOS"
          />
        </div>

        {!fixedCategory ? (
          <div>
            <label
              htmlFor="filter-category"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Category
            </label>
            <Select
              id="filter-category"
              name="category"
              defaultValue={values.category ?? ""}
            >
              <option value="">All categories</option>
              {ASSET_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </Select>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="filter-verification"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Verification status
          </label>
          <Select
            id="filter-verification"
            name="verification"
            defaultValue={values.verification ?? ""}
          >
            <option value="">Any status</option>
            <option value="provider_verified">Platform verified</option>
            <option value="document_verified">Document verified</option>
            <option value="self_reported">Seller reported</option>
            <option value="unverified">Not yet verified</option>
          </Select>
        </div>

        <div>
          <label
            htmlFor="filter-sort"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Sort by
          </label>
          <Select id="filter-sort" name="sort" defaultValue={values.sort ?? "featured"}>
            <option value="featured">Featured first</option>
            <option value="newest">Recently listed</option>
            <option value="mrr_desc">Highest monthly revenue</option>
            <option value="price_asc">Lowest asking price</option>
            <option value="price_desc">Highest asking price</option>
          </Select>
        </div>

        <div>
          <label
            htmlFor="filter-min-price"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Min asking price ($)
          </label>
          <Input
            id="filter-min-price"
            name="minPrice"
            type="number"
            min={0}
            step={1000}
            defaultValue={values.minPriceDollars ?? ""}
            placeholder="0"
          />
        </div>

        <div>
          <label
            htmlFor="filter-max-price"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Max asking price ($)
          </label>
          <Input
            id="filter-max-price"
            name="maxPrice"
            type="number"
            min={0}
            step={1000}
            defaultValue={values.maxPriceDollars ?? ""}
            placeholder="1000000"
          />
        </div>

        <div>
          <label
            htmlFor="filter-min-mrr"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Min monthly revenue ($)
          </label>
          <Input
            id="filter-min-mrr"
            name="minMrr"
            type="number"
            min={0}
            step={500}
            defaultValue={values.minMrrDollars ?? ""}
            placeholder="1000"
          />
        </div>

        <div>
          <label
            htmlFor="filter-min-profit"
            className="mb-1.5 block text-xs font-medium text-slate-600"
          >
            Min monthly profit ($)
          </label>
          <Input
            id="filter-min-profit"
            name="minProfit"
            type="number"
            min={0}
            step={500}
            defaultValue={values.minProfitDollars ?? ""}
            placeholder="500"
          />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        <Link
          href={basePath}
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          Clear filters
        </Link>
        <Button type="submit" size="sm">
          Apply filters
        </Button>
      </div>
    </form>
  );
}
