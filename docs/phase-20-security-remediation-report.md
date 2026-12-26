# Phase 20 — Security & Advisor Remediation Report (Migration `0006` Draft)

**Date:** 2026-12-26  
**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Target Staging Database:** Supabase `hackathon` (`ffqqndqnkrufoczfihyo`, `eu-west-1`, PostgreSQL `17.12.0.012`)  
**Migration File Drafted (NOT APPLIED):** [supabase/migrations/0006_security_and_advisor_remediation.sql](../supabase/migrations/0006_security_and_advisor_remediation.sql)  
**Regression Test File Added:** [tests/phase20-migration-0006.test.ts](../tests/phase20-migration-0006.test.ts)  
**Basis Report:** [docs/phase-19-live-supabase-rls-validation.md](phase-19-live-supabase-rls-validation.md)

> **CRITICAL STATUS:** Migration `0006` has **NOT** been applied to `hackathon` (or any other database). Migrations `0001`–`0005` were **not** modified. No application code was changed, and no deployment occurred.

---

## 1. Original Findings & Root Causes

| Finding | Severity | Phase 19 Evidence | Root Cause |
| --- | --- | --- | --- |
| **`LIVE-01` (`R-01`)** | **HIGH** | `Seller A SELECT revenue_connections.secret_ref` returned `secret_ref_readable=true` (`FAIL`). `listing_reports.admin_notes` & `assigned_to` also retained column-level `SELECT` privileges for `anon` and `authenticated`. | In PostgreSQL, column-level `REVOKE SELECT (col)` is a **no-op** when table-level `SELECT` privilege remains granted via Supabase's default `public` schema privileges. |
| **`LIVE-02` (`O-07`)** | **HIGH (Workflow Bug)** | Valid buyer AAL2 acceptance via `accept_offer_atomic()` raised `P0001: Invalid listing status transition`. | Inside `SECURITY DEFINER` RPCs owned by `postgres`, `current_setting('role', true)` remains `'authenticated'`, not `'service_role'`. Thus `protect_listing_fields()` rejected the RPC's own `published -> under_offer` update. |
| **`LIVE-03` (`AU-05`)** | **MEDIUM (`DB-05` residual)** | Non-owner `Buyer A` logged `listing.status_paused` against `Seller A`'s listing via `log_actor_audit_event()`. | User-tier allowlisted audit actions checked action name and metadata size only, without verifying ownership or existence of `p_resource_id`. |
| **`FUNC-01`** | **LOW (Hygiene)** | `handle_new_user()` had `anon_exec=true` and `auth_exec=true` (`FN-03` returned `0A000`, not `42501`). | PostgreSQL grants `EXECUTE` to `PUBLIC` on new functions by default unless explicitly revoked. |
| **`security_definer_view`** | **ERROR (Advisor, Intentional)** | `public_profiles` and `reporter_safe_reports` use `security_invoker=false`. | Base tables `profiles` and `listing_reports` intentionally block non-owner / non-moderator `SELECT`. Switching either view to `security_invoker=true` would return `0` rows for legitimate users unless base-table RLS were weakened. |
| **Performance Advisors** | **WARN / INFO** | `multiple_permissive_policies` (`25`), `unindexed_foreign_keys` (`28`), `auth_rls_initplan` (`43`), `extension_in_public` (`1`), `unused_index` (`35`). | Overlapping `FOR ALL` policies, missing covering indexes on FK columns, unwrapped `auth.uid()` calls, `pg_trgm` in `public`, and `0`-row DB statistics. |

---

## 2. Exact SQL & Privilege Changes in Migration `0006`

### 2.1 `FIX 1` — `LIVE-01` Least-Privilege Table & Column Grants
| Object | Before (`0001`–`0005`) | After (`0006`) | Rationale |
| --- | --- | --- | --- |
| `public.revenue_connections` | `anon`/`authenticated` had full table grants (`SELECT`/`INSERT`/`UPDATE`/`DELETE`/`TRUNCATE`/`REFERENCES`/`TRIGGER`) incl. `secret_ref`. | **All** revoked from `PUBLIC`, `anon`, `authenticated`. **`SELECT` granted only on 10 non-secret columns** to `authenticated` (`secret_ref` omitted). | Makes `secret_ref` mathematically unreadable by any client role while keeping owner queries & `safe_revenue_connections` working. |
| `public.listing_reports` | `anon`/`authenticated` had full table grants. | **All** revoked from `PUBLIC`, `anon`, `authenticated`. `anon` gets **zero** grants. `authenticated` gets `INSERT` (5 reporter cols), `SELECT` (13 cols, gated by `listing_reports_mod_read_only` MFA AAL2 RLS), and `UPDATE` (5 mod workflow cols, gated by `listing_reports_mod_update` MFA AAL2 RLS). No `DELETE`/`TRUNCATE`/`REFERENCES`/`TRIGGER`. | Preserves `adminResolveReportAction()` for MFA moderators/admins and reporter inserts while eliminating `anon` and destructive grants. Note: non-mods still get `0` rows on base table `SELECT` via RLS. |
| `public.public_profiles` | `anon`/`authenticated` had full table grants incl. write/DDL bits. | `SELECT` only for `anon`, `authenticated`. | Read-only projection view (`security_invoker=false` retained intentionally). |
| `public.reporter_safe_reports` | `authenticated` had full table grants incl. write/DDL bits. | `SELECT` only for `authenticated`; `anon` revoked; filter updated to `(select auth.uid())`. | Preserves reporter privacy and `admin_notes` exclusion (`security_invoker=false` retained intentionally). |
| `public.safe_revenue_connections` | `anon`/`authenticated` had full table grants incl. write/DDL bits. | `SELECT` only for `authenticated`; `anon` revoked. | Matches `revenue_connections` least privilege (`security_invoker=true`). |

### 2.2 `FIX 2` — `LIVE-02` Relational Offer-Acceptance Transition Guard
Updated `public.protect_listing_fields()` to allow `published -> under_offer` **without** introducing any spoofable session GUC or trigger bypass:
- Requires `public.current_aal_level() = 'aal2'`, **AND**
- Requires an existing `public.deals` row for `new.id` with `stage = 'loi_signed'`, joined to a `public.offers` row with `status = 'accepted'`, where `buyer_id = (select auth.uid()) OR seller_id = (select auth.uid())`.
- All other `protect_listing_fields()` restrictions (ownership transfer, `verification_tier`, `last_verified_at`, `is_featured`, `profile_views`, and all invalid status transitions) remain unchanged.

### 2.3 `FIX 3` — `LIVE-03` Resource-Level Authorization in `log_actor_audit_event()`
- Rejects `p_resource_id IS NULL`.
- Uses `v_uid uuid := (select auth.uid())`.
- **User-tier ownership/evidence checks:**
  - `listing.draft_created`, `listing.updated`, `listing.submitted_for_review`, `listing.status_pending_review`, `listing.status_paused`, `listing.status_archived` → `p_resource_type = 'listings'` AND `public.is_listing_owner(p_resource_id)`.
  - `access_request.approved`, `access_request.rejected`, `access_request.revoked` → `p_resource_type = 'access_requests'` AND caller owns the linked listing.
  - `nda.accepted` → `p_resource_type = 'listings'` AND caller has an actual row in `public.nda_acceptances`.
  - `offer.countered` → `p_resource_type = 'offers'` AND caller is a party (`buyer_id`/`seller_id`) AND created a `countered` child offer referencing `parent_offer_id = p_resource_id`.
- **Moderator/Admin-tier checks (`is_mod_or_admin_mfa()`):** Verifies exact `p_resource_type` and row existence in `listings`, `business_verifications`, or `listing_reports`.
- **Admin-tier checks (`is_admin_mfa()`):** Verifies `p_resource_type = 'profiles'` and profile existence.

### 2.4 `FIX 4` — Function Execute Privileges
- `revoke all on function public.handle_new_user() from public, anon, authenticated;` (trigger-only function; Postgres still invokes it automatically on `auth.users` insert).
- Reaffirmed `revoke all ... from public, anon; grant execute ... to authenticated;` on `accept_offer_atomic(uuid)` and `log_actor_audit_event(text, text, uuid, jsonb)`.
- **Intentionally preserved:** The 5 RLS helper functions (`has_role`, `is_admin_mfa`, `is_mod_or_admin_mfa`, `is_listing_owner`, `has_approved_nda_access`) keep their existing grants because RLS policies targeting `public` (including `anon` reads on published listings) invoke them and PostgreSQL does not guarantee short-circuiting of `OR` clauses.

### 2.5 `FIX 5` — `SECURITY DEFINER` Views Assessment
| View | Decision | Reason |
| --- | --- | --- |
| `public.public_profiles` | Keep `security_invoker = false`; strip write grants | `profiles` base RLS strictly restricts reads to `id = auth.uid() OR is_admin_mfa()`. Switching to `security_invoker = true` breaks public profile lookups unless base-table RLS is weakened. View exposes only non-sensitive columns where `status = 'active'`. |
| `public.reporter_safe_reports` | Keep `security_invoker = false`; strip write grants; `anon` revoked | `listing_reports` base RLS strictly restricts reads to `is_mod_or_admin_mfa()` so `admin_notes` never leaks. Switching to `security_invoker = true` breaks reporter status visibility. View filters by `reporter_id = (select auth.uid()) OR is_mod_or_admin_mfa()` and omits `admin_notes` / `assigned_to`. |

### 2.6 `FIX 6` — Safe Performance Advisor Improvements
- **Applied safely in `0006`:**
  - Split overlapping `FOR ALL` policies into explicit `FOR INSERT` / `FOR UPDATE` / `FOR DELETE` (`TO authenticated`) on `listing_attributes`, `listing_private_details`, `verification_badges`, and `subscription_plans` (leaves `offers` policies untouched to preserve clarity).
  - Added 15 targeted `CREATE INDEX IF NOT EXISTS` covering indexes on high-value FK columns (`ai_valuations.requested_by`, `billing_transactions.user_id`, `business_verifications.requested_by`, `commission_records.seller_id`, `deals.listing_id`, `document_access_logs.actor_id`, `featured_placements.listing_id`, `listing_reports.listing_id`, `listing_reports.reporter_id`, `messages.sender_id`, `nda_acceptances.buyer_id`, `offers.created_by`, `offers.parent_offer_id`, `saved_listings.listing_id`, `recently_viewed_listings.listing_id`).
- **Explicitly deferred (not changed in `0006`):**
  - `unused_index` (`35`): Empty DB (`0` rows) — never drop indexes without production usage data.
  - `extension_in_public` (`pg_trgm`): `idx_listings_title_trgm` depends on `public.gin_trgm_ops`; relocating adds operator/search-path risk with minimal security gain.
  - Remaining `auth_rls_initplan` wraps on untouched policies: Defer to a dedicated performance pass after staging load testing to keep `0006` minimal and auditable.

---

## 3. Verification Results

### 3.1 Automated Local Checks
| Check | Command | Result |
| --- | --- | --- |
| Python AI Service tests | `python -m unittest discover -s apps\ai-service\tests -v` | **PASS — 7/7** (`0.002s`) |
| TypeScript typecheck | `pnpm run typecheck` | **PASS — 0 errors** (`@bm/shared` + `@bm/web`) |
| ESLint | `pnpm run lint` | **PASS — 0 warnings, 0 errors** *(deprecation notice for `next lint` in Next 16)* |
| Vitest suite (incl. 6 new `0006` tests) | `pnpm run test` | **PASS — 7/7 files, 46/46 tests** (`3.05s`) |
| Next.js production build | `pnpm run build` | **PASS — 45/45 dynamic routes** (`Next.js 15.5.31`) |

### 3.2 Live PostgreSQL Dry-Run Against `hackathon`
- **Status: `BLOCKED / NOT EXECUTED`** in this turn.
- **Reason:** Following an Antigravity server restart during Phase 20, the `supabase_mcp` tool interface (`call_mcp_tool`) became unavailable in the active toolset, and `psql` is not installed locally on Windows.
- **No results fabricated.** Re-run the rolled-back live PostgreSQL dry-run (testing `T1`–`T14` covering `LIVE-01` neg/pos, `listing_reports` anon/reporter/mod, `LIVE-02` direct flip neg / self-accept neg / valid AAL2 accept pos, `LIVE-03` non-owner neg / owner pos / forged NDA neg / real NDA pos, `FUNC-01` `handle_new_user()` revoked, `anon` view reads, and column privilege matrix) as soon as Supabase MCP reconnects — **before** approving permanent application of `0006`.

---

## 4. Projected Supabase Advisor Impact (After `0006` Is Applied)
- `anon_security_definer_function_executable`: reduced from `6` to `5` (`handle_new_user()` removed).
- `authenticated_security_definer_function_executable`: reduced from `8` to `7` (`handle_new_user()` removed).
- `multiple_permissive_policies`: substantially reduced (4 of 5 flagged tables resolved; `offers` intentionally left with 2 distinct `INSERT` policies).
- `unindexed_foreign_keys`: reduced from `28` to `13` (15 highest-value FK indexes added).
- `security_definer_view` (`2`), `rls_enabled_no_policy` (`1` on `webhook_events`), `extension_in_public` (`1`), `unused_index` (`35`): unchanged by intentional design.

---

## 5. Remaining Risks & Rollback Considerations

### Remaining Risks
1. **Live dry-run still required** before applying `0006` to `hackathon` (not yet executed against PostgreSQL 17 due to post-restart MCP unavailability).
2. **`listing_reports` `authenticated` column privileges:** `admin_notes` and `assigned_to` remain `SELECT`/`UPDATE`-granted to `authenticated` so `adminResolveReportAction()` works under MFA-verified mod/admin sessions; ordinary users are blocked solely by RLS (`listing_reports_mod_read_only`). Moving report moderation behind a server-only/RPC layer in a future phase would allow removing those column grants from `authenticated` entirely.
3. **`seller` listing status edge case (`LIVE-02`):** Once a deal exists in `loi_signed` with an accepted offer, an AAL2 seller can also update their own listing `published -> under_offer` directly (benign, as the listing genuinely has an accepted offer).
4. **Full end-to-end PostgREST + Auth MFA tests** (with real HTTP JWTs & TOTP enrollment) remain outstanding for staging validation.

### Rollback Considerations
Migration `0006` is fully additive/replaceable and does not delete data or drop tables/columns. If rollback is ever required after applying `0006`:
1. Re-run function definitions for `protect_listing_fields()` and `log_actor_audit_event()` from `0005_security_remediation.sql` (and `reporter_safe_reports` view if needed).
2. Recreate the 4 split `FOR ALL` policies from `0002`/`0004` (`listing_attributes_owner_write`, `listing_private_owner_write`, `verification_badges_mod_write`, `subscription_plans_admin_write`).
3. Drop only the 15 newly added `idx_*` FK indexes (optional — safe to leave).
4. **Do NOT** re-grant `SELECT` on `revenue_connections.secret_ref` or `EXECUTE` on `handle_new_user()` during rollback unless required for an emergency compatibility fix, as those close genuine security exposures.

---

## 6. Final Readiness Classification

**`DRAFT READY FOR REVIEW — NOT YET APPLIED`**
- Local SQL syntax invariants, non-destructiveness, Python tests (`7/7`), TypeScript (`0` errors), ESLint (`0` errors), Vitest (`46/46`), and Next.js build (`45/45` routes) all pass.
- **Required gate before applying `0006`:** Reconnect Supabase MCP (or install `psql` / authenticate Supabase CLI), execute the atomic rolled-back live dry-run of `0006` against `hackathon` (`ffqqndqnkrufoczfihyo`), verify all 14 positive/negative assertions pass, and confirm explicit user approval before running `0006`.
