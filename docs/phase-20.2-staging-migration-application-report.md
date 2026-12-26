# Phase 20.2 — Staging Migration `0006` Application & Verification Report

**Date:** 2026-12-26  
**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Target Staging Project:** Supabase `hackathon` (`ffqqndqnkrufoczfihyo`, `eu-west-1`, PostgreSQL `17.12.0.012`, `ACTIVE_HEALTHY`)  
**Migration Applied:** [supabase/migrations/0006_security_and_advisor_remediation.sql](../supabase/migrations/0006_security_and_advisor_remediation.sql)  
**Recorded Version:** `20261226160616` (`0006_security_and_advisor_remediation`) — **applied exactly once**  
**Scope:** Staging (`hackathon`) **only**. No Production project touched. Migrations `0001`–`0005` untouched. No application code modified. No secrets exposed.

---

## 1. Project Identity & Pre-Execution Gates

| Gate | Status | Evidence |
| --- | --- | --- |
| Project ref matches `ffqqndqnkrufoczfihyo` | **PASS** | `hackathon` (`ffqqndqnkrufoczfihyo`, `eu-west-1`, `ACTIVE_HEALTHY`, Postgres `17.12.0.012`) |
| Separate from other project | **PASS** | Inactive `umanshaikh's Project` (`hdoospbknnqelddgzeky`) untouched; no Production ref exists in account |
| `0001`–`0005` recorded & `0006` not yet applied | **PASS** | `list_migrations` returned exactly `0001`–`0005` pre-execution |
| Pre-migration snapshot captured | **PASS** | `31` RLS-enabled tables, `59` policies, `77` indexes, `0` user/listing rows |
| Recovery / backup posture | **PASS (with note)** | Staging DB holds `0` customer rows; `0006` is additive/reversible (rollback outline in [Phase 20 report](phase-20-security-remediation-report.md)), and migrations `0001`–`0005` are committed on Git `main` (`50c7aa2`). *Note: free-tier Supabase projects do not enable PITR — Production requires Supabase Pro with PITR per approved architecture.* |

---

## 2. Migration Execution Result

- **Tool:** Supabase MCP `apply_migration` (`name: "0006_security_and_advisor_remediation"`)
- **Result:** `{"success":true}` (executed **once**, zero errors, zero retries)
- **Verified Migration History (`list_migrations`):**
  1. `20261226055828` — `0001_initial_schema`
  2. `20261226060352` — `0002_rls_and_security`
  3. `20261226060558` — `0003_buyer_features_and_security_fixes`
  4. `20261226060621` — `0004_admin_trust_ai_monetization_dealroom`
  5. `20261226060759` — `0005_security_remediation`
  6. `20261226160616` — `0006_security_and_advisor_remediation`

---

## 3. Before / After Database State

| Metric / Privilege | BEFORE `0006` | AFTER `0006` |
| --- | --- | --- |
| `auth.users` / `profiles` / `listings` rows | `0` / `0` / `0` | `0` / `0` / `0` |
| Tables with RLS enabled / disabled | `31` / `0` | `31` / `0` |
| `pg_policies` (`public`) | `59` | **`67`** (`+8` split `FOR ALL` policies) |
| `pg_indexes` (`public`) | `77` | **`92`** (`+15` targeted FK covering indexes) |
| `authenticated` `SELECT revenue_connections.secret_ref` | `true` | **`false`** |
| `anon` `SELECT revenue_connections.secret_ref` | `true` | **`false`** |
| `authenticated` `SELECT revenue_connections.provider` | `true` | **`true`** |
| `anon` `SELECT listing_reports.admin_notes` | `true` | **`false`** |
| `anon` / `authenticated` `EXECUTE handle_new_user()` | `true` / `true` | **`false` / `false`** |
| `anon` / `authenticated` `EXECUTE accept_offer_atomic(uuid)` | `false` / `true` | **`false` / `true`** |
| `anon` / `authenticated` `EXECUTE log_actor_audit_event(...)` | `false` / `true` | **`false` / `true`** |
| `md5(protect_listing_fields())` | `0f5d4e693963e0fe583c5f48308f26be` | **`94e0973efc51547f3e1bd8cc7fbab339`** |
| `md5(log_actor_audit_event(...))` | `0a08de6f936755def92ec5361b3d3456` | **`a7951ef7c52b0bdc7ba913b774ca54fd`** |

---

## 4. Post-Migration Live Verification Results (Rolled-Back Test Fixtures — Zero Residue)

| Test ID | Category | Check | Result | Evidence |
| --- | --- | --- | --- | --- |
| `POST-01-trigger` | Security | `on_auth_user_created` fires after `EXECUTE` revoked | **PASS** | `profiles_created=6` |
| `POST-02-secret-ref-neg` | Security | Seller A reads `revenue_connections.secret_ref` | **PASS** | `42501: permission denied for table revenue_connections` |
| `POST-03-safe-rev-pos` | Security | Seller A reads `safe_revenue_connections` | **PASS** | `rows=1` |
| `POST-04-reports-anon-neg` | Security | `anon` queries `listing_reports` | **PASS** | `42501: permission denied for table listing_reports` |
| `POST-05-reporter-view-pos` | Security | Reporter reads own report via `reporter_safe_reports` | **PASS** | `rows=1` |
| `POST-06-reporter-insert-pos` | Security | Buyer B inserts own report with 5-col `INSERT` grant | **PASS** | `inserted cleanly` |
| `POST-07-mod-update-pos` | Security | Mod AAL2 updates `listing_reports` (`status`, `admin_notes`, `assigned_to`) | **PASS** | `rows=1` |
| `POST-08-audit-nonowner-neg` | Security | Non-owner logs `listing.status_paused` on Seller A listing | **PASS** | `P0001: Unauthorized audit resource for action listing.status_paused` |
| `POST-09-audit-owner-pos` | Security | Owner logs `listing.status_paused` on own listing | **PASS** | `logged` |
| `POST-10-self-accept-neg` | Offer workflow | Seller A self-accepts own counteroffer | **PASS** | `P0001: You cannot accept your own offer or counteroffer` |
| `POST-11-unauth-accept-neg` | Offer workflow | Unrelated Buyer B tries to accept Buyer A / Seller A offer | **PASS** | `P0001: Unauthorized party` |
| `POST-12-invalid-transition-neg` | Offer workflow | Seller B flips `published -> sold` directly | **PASS** | `P0001: Invalid listing status transition` |
| `POST-13-valid-accept-pos` | Offer workflow | Buyer A AAL2 accepts Seller A counteroffer via `accept_offer_atomic()` | **PASS** | `deal=true, listing_status=under_offer` |
| `POST-14-anon-read-pos` | Security | `anon` reads `public_profiles` + remaining `published` listings | **PASS** | `public_profiles(6)+published(1)=7` |

**Total: 14 / 14 PASS.** Synthetic fixtures rolled back automatically (`auth_users=0`, `profiles=0`, `listings=0`).

---

## 5. Supabase Advisor Comparison (Before vs After `0006`)

### Security Advisors
| Lint | Level | Before | After | Classification / Notes |
| --- | --- | --- | --- | --- |
| `anon_security_definer_function_executable` ([0028](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)) | `WARN` | `6` | **`5`** | **`handle_new_user()` eliminated.** Remaining 5 are RLS helper functions intentionally kept executable for existing `public` policies. |
| `authenticated_security_definer_function_executable` ([0029](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)) | `WARN` | `8` | **`7`** | **`handle_new_user()` eliminated.** Remaining 7 are 5 RLS helpers + 2 intentional authenticated RPCs (`accept_offer_atomic`, `log_actor_audit_event`). |
| `security_definer_view` ([0010](https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view)) | `ERROR` | `2` | `2` | **Intentional:** `public_profiles` and `reporter_safe_reports` keep `security_invoker=false` to expose narrow safe projections without loosening base-table RLS. Write grants revoked. |
| `extension_in_public` ([0014](https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public)) | `WARN` | `1` | `1` | **Deferred hygiene:** `pg_trgm` remains in `public` (`idx_listings_title_trgm` depends on it). |
| `rls_enabled_no_policy` ([0008](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)) | `INFO` | `1` | `1` | **Intentional posture:** `public.webhook_events` is default-deny (`service_role` only). |

### Performance Advisors
| Lint | Level | Before | After | Notes |
| --- | --- | --- | --- | --- |
| `multiple_permissive_policies` ([0006](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies)) | `WARN` | `25` | **`5`** (`-80%`) | 4 overlapping `FOR ALL` tables resolved cleanly; remaining `5` are the intentional `offers` dual `INSERT` policies. |
| `unindexed_foreign_keys` ([0001](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)) | `INFO` | `28` | **`13`** (`-54%`) | 15 high-value FK indexes added. |
| `auth_rls_initplan` ([0003](https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan)) | `WARN` | `43` | `43` | Deferred optimization pass after staging load testing. |
| `unused_index` ([0005](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index)) | `INFO` | `35` | `47` | **Expected new informational count:** 12+ new FK indexes report unused solely because the DB currently has `0` rows and no query traffic. Zero new security findings. |

---

## 6. Application Regression Results

| Check | Command | Result |
| --- | --- | --- |
| Python AI service tests | `python -m unittest discover -s apps\ai-service\tests -v` | **PASS — 7/7** (`0.001s`) |
| TypeScript typecheck | `pnpm run typecheck` | **PASS — 0 errors** (`@bm/shared` + `@bm/web`) |
| ESLint | `pnpm run lint` | **PASS — 0 warnings, 0 errors** *(Next 16 deprecation notice)* |
| Vitest suite | `pnpm run test` | **PASS — 7/7 files, 46/46 tests** (`1.97s`) |
| Next.js production build | `pnpm run build` | **PASS — 45/45 dynamic routes** (`Next.js 15.5.31`) |

---

## 7. Remaining Risks & Next Steps
1. **`SUPABASE_SERVICE_ROLE_KEY` & Auth URL config:** Still needs manual local setup in `apps/web/.env.local` and Supabase Dashboard → **Authentication → URL Configuration** (`http://localhost:3000/auth/callback`) for live browser Auth/MFA tests.
2. **External staging integrations still unconfigured:** Upstash Redis, Cloudflare R2, ClamAV, Resend, Stripe/Razorpay test keys, and private FastAPI deployment remain pending.
3. **Production readiness caveat:** Staging DB (`hackathon`) is free-tier without PITR. Production must use a **separate Supabase Pro project with PITR** and requires **separate explicit approval** before applying migrations `0001`–`0006`.
4. **Deferred hygiene/perf:** Remaining `13` unindexed FKs, `43` `auth_rls_initplan` wraps, `pg_trgm` relocation, and `listing_reports` RPC migration.

---

## 8. Final Staging Readiness Classification

**`STAGING DATABASE SECURITY HARDENED (0001–0006 LIVE & VERIFIED) — NOT YET PRODUCTION READY`**

All live PostgreSQL 17 `LIVE-01`, `LIVE-02`, `LIVE-03`, and `FUNC-01` findings are **FIXED and verified on `hackathon` (`ffqqndqnkrufoczfihyo`)**. Full staging readiness still awaits live HTTP Auth/MFA testing and external service configuration (Upstash Redis, R2, ClamAV, Resend, Stripe/Razorpay test mode).
