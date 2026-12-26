import {
  MarketplaceBrowseView,
  type ExploreSearchParams,
} from "@/components/marketplace/browse-view";

export const metadata = { title: "SaaS Businesses for Sale" };

export default async function SaasCategoryPage({
  searchParams,
}: {
  searchParams: Promise<ExploreSearchParams>;
}) {
  return (
    <MarketplaceBrowseView
      searchParams={await searchParams}
      fixedCategory="saas"
      basePath="/categories/saas"
      heading="SaaS businesses for sale"
      subheading="Discover recurring-revenue B2B and B2C software products with transparent financial disclosures."
    />
  );
}
