import {
  MarketplaceBrowseView,
  type ExploreSearchParams,
} from "@/components/marketplace/browse-view";

export const metadata = { title: "Websites for Sale" };

export default async function WebsitesCategoryPage({
  searchParams,
}: {
  searchParams: Promise<ExploreSearchParams>;
}) {
  return (
    <MarketplaceBrowseView
      searchParams={await searchParams}
      fixedCategory="website"
      basePath="/categories/websites"
      heading="Websites for sale"
      subheading="Explore content publications, directories, lead-generation sites, and affiliate properties."
    />
  );
}
