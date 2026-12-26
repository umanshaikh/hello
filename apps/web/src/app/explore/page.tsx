import {
  MarketplaceBrowseView,
  type ExploreSearchParams,
} from "@/components/marketplace/browse-view";

export const metadata = { title: "Explore Businesses" };

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<ExploreSearchParams>;
}) {
  return (
    <MarketplaceBrowseView
      searchParams={await searchParams}
      basePath="/explore"
      heading="Explore online businesses"
      subheading="Search across SaaS, AI tools, micro-SaaS, mobile apps, e-commerce stores, websites, and digital products."
    />
  );
}
