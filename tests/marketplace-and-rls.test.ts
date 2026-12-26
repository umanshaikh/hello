import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { filterMarketplaceListings } from "@/modules/marketplace/filter";
import { SAMPLE_MARKETPLACE_LISTINGS } from "@/modules/marketplace/sample-listings";

describe("marketplace filtering & trust rules", () => {
  it("never returns sample listings when filtering for platform verified", () => {
    const result = filterMarketplaceListings(SAMPLE_MARKETPLACE_LISTINGS, {
      verification: "provider_verified",
      sort: "featured",
      page: 1,
      pageSize: 20,
    });
    expect(result.total).toBe(0);
    expect(result.items).toHaveLength(0);
  });

  it("filters by category, search query, and asking price bounds", () => {
    const saas = filterMarketplaceListings(SAMPLE_MARKETPLACE_LISTINGS, {
      category: "saas",
      sort: "mrr_desc",
      page: 1,
      pageSize: 10,
    });
    expect(saas.items.length).toBeGreaterThan(0);
    expect(saas.items.every((item) => item.category === "saas")).toBe(true);

    const search = filterMarketplaceListings(SAMPLE_MARKETPLACE_LISTINGS, {
      q: "invoice",
      sort: "featured",
      page: 1,
      pageSize: 10,
    });
    expect(search.total).toBe(1);
    expect(search.items[0]?.slug).toContain("invoice");
  });

  it("paginates deterministically", () => {
    const page1 = filterMarketplaceListings(SAMPLE_MARKETPLACE_LISTINGS, {
      sort: "newest",
      page: 1,
      pageSize: 4,
    });
    const page2 = filterMarketplaceListings(SAMPLE_MARKETPLACE_LISTINGS, {
      sort: "newest",
      page: 2,
      pageSize: 4,
    });
    expect(page1.items).toHaveLength(4);
    expect(page2.items).toHaveLength(4);
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);
    expect(page1.totalPages).toBe(Math.ceil(SAMPLE_MARKETPLACE_LISTINGS.length / 4));
  });
});

describe("database migration security invariants", () => {
  const REQUIRED_TABLES = [
    "profiles",
    "user_roles",
    "listings",
    "listing_private_details",
    "listing_attributes",
    "business_metrics",
    "revenue_connections",
    "revenue_snapshots",
    "business_verifications",
    "data_room_documents",
    "access_requests",
    "nda_acceptances",
    "conversations",
    "messages",
    "offers",
    "deals",
    "subscriptions",
    "notifications",
    "webhook_events",
    "audit_logs",
  ];

  it("defines all 20 tables and enables RLS on every single one", () => {
    const schemaPath = path.resolve(
      __dirname,
      "../supabase/migrations/0001_initial_schema.sql",
    );
    const rlsPath = path.resolve(
      __dirname,
      "../supabase/migrations/0002_rls_and_security.sql",
    );
    const schemaSql = readFileSync(schemaPath, "utf8");
    const rlsSql = readFileSync(rlsPath, "utf8");

    for (const table of REQUIRED_TABLES) {
      expect(schemaSql).toContain(`create table public.${table}`);
      expect(rlsSql).toContain(
        `alter table public.${table} enable row level security;`,
      );
    }

    // Ensure secret_ref is revoked from client roles
    expect(rlsSql).toContain(
      "revoke select (secret_ref) on public.revenue_connections from anon, authenticated;",
    );
    // Ensure audit logs and NDA acceptances are immutable
    expect(rlsSql).toContain("trg_audit_logs_immutable");
    expect(rlsSql).toContain("trg_nda_acceptances_immutable");
  });
});
