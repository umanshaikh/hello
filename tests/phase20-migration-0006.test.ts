import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATION_0006_PATH = path.resolve(
  __dirname,
  "../supabase/migrations/0006_security_and_advisor_remediation.sql",
);

const sql0006 = readFileSync(MIGRATION_0006_PATH, "utf8");
const sql0006NoComments = sql0006.replace(/--.*$/gm, "");

describe("Phase 20 — Migration 0006 Security & Advisor Remediation", () => {
  it("is additive and non-destructive (no DROP TABLE / TRUNCATE / DELETE / DISABLE RLS)", () => {
    expect(sql0006NoComments).not.toMatch(/\bdrop\s+table\b/i);
    expect(sql0006NoComments).not.toMatch(/\bdrop\s+index\b/i);
    expect(sql0006NoComments).not.toMatch(/\btruncate\b/i);
    expect(sql0006NoComments).not.toMatch(/\bdisable\s+row\s+level\s+security\b/i);
    expect(sql0006NoComments).not.toMatch(/\bdelete\s+from\b/i);
  });

  it("LIVE-01: revokes table-level grants on revenue_connections before granting safe columns", () => {
    expect(sql0006NoComments).toContain(
      "revoke all privileges on table public.revenue_connections from public, anon, authenticated;",
    );
    const revGrantEnd = sql0006NoComments.indexOf(
      "on table public.revenue_connections to authenticated;",
    );
    const revGrantStart = sql0006NoComments.lastIndexOf("grant select (", revGrantEnd);
    const grantBlock = sql0006NoComments.slice(revGrantStart, revGrantEnd);
    expect(revGrantStart).toBeGreaterThan(-1);
    expect(grantBlock).not.toContain("secret_ref");
    expect(sql0006).toContain(
      "revoke all privileges on table public.listing_reports from public, anon, authenticated;",
    );
    expect(sql0006).toContain(
      "revoke all privileges on table public.public_profiles from public, anon, authenticated;",
    );
    expect(sql0006).toContain(
      "revoke all privileges on table public.reporter_safe_reports from public, anon, authenticated;",
    );
    expect(sql0006).toContain(
      "revoke all privileges on table public.safe_revenue_connections from public, anon, authenticated;",
    );
  });

  it("LIVE-02: fixes published -> under_offer transition with relational deals+offers invariant (no GUC hack)", () => {
    expect(sql0006).toContain("old.status = 'published'");
    expect(sql0006).toContain("new.status = 'under_offer'");
    expect(sql0006).toContain("from public.deals d");
    expect(sql0006).toContain("join public.offers o on o.id = d.accepted_offer_id");
    expect(sql0006).toContain("o.status = 'accepted'");
    expect(sql0006).toContain("d.stage = 'loi_signed'");
    expect(sql0006).not.toMatch(/set_config\s*\(\s*'app\./i);
  });

  it("LIVE-03: enforces resource ownership & existence inside log_actor_audit_event()", () => {
    expect(sql0006).toContain("if p_resource_id is null then");
    expect(sql0006).toContain("p_resource_type <> 'listings' or not public.is_listing_owner(p_resource_id)");
    expect(sql0006).toContain("from public.access_requests ar");
    expect(sql0006).toContain("from public.nda_acceptances na");
    expect(sql0006).toContain("where c.parent_offer_id = o.id");
    expect(sql0006).toContain("from public.business_verifications bv");
    expect(sql0006).toContain("from public.listing_reports lr");
    expect(sql0006).toContain("from public.profiles p");
  });

  it("FUNC-01: revokes direct EXECUTE on trigger function handle_new_user()", () => {
    expect(sql0006).toContain(
      "revoke all on function public.handle_new_user() from public, anon, authenticated;",
    );
    expect(sql0006).toContain(
      "revoke all on function public.accept_offer_atomic(uuid) from public, anon;",
    );
    expect(sql0006).toContain(
      "grant execute on function public.accept_offer_atomic(uuid) to authenticated;",
    );
  });

  it("SAFE-01: splits overlapping FOR ALL policies without dropping safety checks and adds targeted FK indexes", () => {
    expect(sql0006).toContain('drop policy if exists "listing_attributes_owner_write"');
    expect(sql0006).toContain('drop policy if exists "listing_private_owner_write"');
    expect(sql0006).toContain('drop policy if exists "verification_badges_mod_write"');
    expect(sql0006).toContain('drop policy if exists "subscription_plans_admin_write"');
    expect(sql0006).toContain("create index if not exists idx_deals_listing_id");
    expect(sql0006).toContain("create index if not exists idx_billing_transactions_user_id");
    expect(sql0006).toContain("create index if not exists idx_offers_created_by");
  });
});
