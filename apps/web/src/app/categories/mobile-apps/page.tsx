import {
  MarketplaceBrowseView,
  type ExploreSearchParams,
} from "@/components/marketplace/browse-view";

export const metadata = { title: "Mobile Apps for Sale" };

export default async function MobileAppsCategoryPage({
  searchParams,
}: {
  searchParams: Promise<ExploreSearchParams>;
}) {
  return (
    <MarketplaceBrowseView
      searchParams={await searchParams}
      fixedCategory="mobile_app"
      basePath="/categories/mobile-apps"
      heading="Mobile applications for sale"
      subheading="Browse iOS and Android apps with subscription or in-app purchase revenue models."
    />
  );
}
