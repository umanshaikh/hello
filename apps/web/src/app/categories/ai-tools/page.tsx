import {
  MarketplaceBrowseView,
  type ExploreSearchParams,
} from "@/components/marketplace/browse-view";

export const metadata = { title: "AI Tools for Sale" };

export default async function AiToolsCategoryPage({
  searchParams,
}: {
  searchParams: Promise<ExploreSearchParams>;
}) {
  return (
    <MarketplaceBrowseView
      searchParams={await searchParams}
      fixedCategory="ai_tool"
      basePath="/categories/ai-tools"
      heading="AI tools for sale"
      subheading="Explore applied AI applications, copilots, automation workflows, and usage-based software."
    />
  );
}
