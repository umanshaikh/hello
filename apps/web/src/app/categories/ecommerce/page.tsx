import {
  MarketplaceBrowseView,
  type ExploreSearchParams,
} from "@/components/marketplace/browse-view";

export const metadata = { title: "E-commerce Businesses for Sale" };

export default async function EcommerceCategoryPage({
  searchParams,
}: {
  searchParams: Promise<ExploreSearchParams>;
}) {
  return (
    <MarketplaceBrowseView
      searchParams={await searchParams}
      fixedCategory="ecommerce"
      basePath="/categories/ecommerce"
      heading="E-commerce businesses for sale"
      subheading="Find DTC brands, online retail stores, and recurring subscription commerce businesses."
    />
  );
}
