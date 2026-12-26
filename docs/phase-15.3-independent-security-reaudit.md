# Phase 15.3 — Independent Security Re-Audit

**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Audit Date:** 2026-12-24  
**Scope:** Independent adversarial verification of all Phase 15.2 remediations (`0005_security_remediation.sql`, `layout.tsx`, `csrf.ts`, `rate-limit-core.ts`, `download-url/route.ts`, `auth/actions.ts`, `seller/actions.ts`, `buyer/actions.ts`, and `tests/phase15-remediation.test.ts`).  
**Mode:** **AUDIT ONLY** — zero application code, migrations, dependencies, or configurations were modified.

---

## 1. Re-Verification of Original Critical & High Findings

| Finding | Original Severity | Re-Audit Status | Updated Severity | Evidence & Exact Reference |
| :--- | :---: | :---: | :---: | :--- |
| **DB-01** | CRITICAL | **FIXED** *(code/SQL)* | Resolved *(live DB test pending)* | `supabase/migrations/0005_security_remediation.sql` lines 139–175: `protect_data_room_document_fields()` locks `listing_id`, `uploaded_by`, `object_key`, `original_filename`, `doc_category`, `mime_type`, `size_bytes`, `sha256_checksum`, `scan_status`, `scanned_at`, `created_at` unless `is_service_role()`. `data_room_docs_owner_insert` enforces `scanned_at is null` and `object_key like 'quarantine/<listing_id>/%'`. Owners retain only soft-delete (`deleted_at`) and `access_level` updates. |
| **DB-02** | CRITICAL | **FIXED** *(code/SQL)* | Resolved *(live DB test pending)* | `0005_security_remediation.sql` lines 181–205: `protect_access_request_fields()` locks `listing_id`, `buyer_id`, `message`, `created_at`, and requires `reviewed_by = auth.uid()` whenever `status` or `reviewed_by` changes. |
| **DB-03** | HIGH | **FIXED** *(DB)* / Minor UX gap | LOW *(UI only — see NEW-01)* | `0005_security_remediation.sql` lines 210–330: non-destructive `created_by` column added, backfilled, set `NOT NULL`, made immutable in `protect_offer_fields()`, checked `created_by = auth.uid()` on both insert policies, and enforced `if v_offer.created_by = v_uid then raise exception` inside `accept_offer_atomic()`. Both `seller/actions.ts` and `buyer/actions.ts` explicitly populate `created_by: session.userId`. |
| **DB-04** | HIGH | **FIXED** *(code/SQL)* | Resolved *(live DB test pending)* | `0005_security_remediation.sql` lines 354–368: base-table `SELECT` on `listing_reports` restricted strictly to `public.is_mod_or_admin_mfa()`. `admin_notes`/`assigned_to` revoked from `anon`. Reporters read solely through `reporter_safe_reports` (`security_invoker = false`, filtered by `reporter_id = auth.uid() or public.is_mod_or_admin_mfa()`), omitting `admin_notes` and `assigned_to`. *(Correctly kept `admin_notes` readable for MFA-verified admins/moderators.)* |
| **DB-05** | HIGH | **PARTIALLY FIXED** | **MEDIUM** | `0005_security_remediation.sql` lines 374–440: privileged actions (`admin.*`, `moderation.*`, `verification.*`, `report.*`) now enforce MFA `AAL2` role checks, `offer.accepted` is disallowed entirely, and metadata is capped at `4 KB`. **Gap:** non-privileged actions (`listing.draft_created`, `access_request.approved`, `nda.accepted`, `offer.countered`) can still be called directly by any authenticated user with arbitrary `p_resource_id` without verifying ownership or that the action occurred. |
| **DB-06** | HIGH | **FIXED** *(code/SQL)* | Resolved | `0005_security_remediation.sql` lines 19–133, 142, 184, 224, 286, 379: all recreated helper/trigger/RPC functions pin `set search_path = public`. Functions from `0001`/`0002` (`handle_new_user`, `has_role`, `is_admin_mfa`, `is_mod_or_admin_mfa`, `is_listing_owner`, `has_approved_nda_access`) already pin `search_path = public`. |
| **FE-01** | HIGH | **NOT VERIFIED** *(code fixed; browser runtime untested)* | MEDIUM *(until Staging browser check)* | `apps/web/src/app/layout.tsx` lines 10, 26–30: `export const dynamic = "force-dynamic"` forces SSR on all 45 routes (confirmed `ƒ (Dynamic)` in build output) and reads `x-nonce` via `headers()` without weakening `'nonce-...' 'strict-dynamic'`. **Must** be verified in a real Chromium browser against `next start`/Staging to confirm zero CSP console violations during React hydration. |
| **API-01** | HIGH | **FIXED** | Resolved | `apps/web/src/lib/csrf.ts` lines 7–33 fails closed when both `Origin` and `Referer` are missing/malformed. `apps/web/src/app/api/v1/documents/[docId]/download-url/route.ts` enforces `verifySameOrigin()`, `getAuthenticatedSession()`, `checkRateLimit()`, and `z.string().uuid()`. `presign-upload` and `billing/checkout` also enforce `checkRateLimit()`. |
| **API-02 & AUTH-02** | HIGH | **PARTIALLY FIXED** | **MEDIUM** | `apps/web/src/lib/rate-limit-core.ts` adds TTL pruning, `MAX_LOCAL_BUCKETS = 2000` cap, fail-closed `backend: "unavailable"` in production, `cf-connecting-ip`/`x-real-ip` preference, and HMAC-SHA256 `hashRateLimitKey()`. **Remaining gaps:** hardcoded fallback salt if env vars are unset in prod (`NEW-02`), no fetch timeout (`NEW-03`), and generic error copy in `registerAction`/`forgotPasswordAction` (`NEW-04`). |

---

## 2. Migration `0005` Independent Review

- **Trigger correctness:** `protect_data_room_document_fields`, `protect_access_request_fields`, `protect_offer_fields`, `protect_deal_fields`, `protect_listing_fields`, `protect_profile_fields`, and `deny_mutation` all run `BEFORE UPDATE` (or `UPDATE OR DELETE`) cleanly.
- **Service-role exception safety:** `is_service_role()` checks `coalesce(current_setting('role', true), '') = 'service_role'`, which is accurate under Supabase PostgREST. Ensure no custom database roles ever receive `SET ROLE service_role`.
- **Backward compatibility & idempotency:** All statements use `create or replace function`, `drop trigger if exists`, `drop policy if exists`, `add column if not exists`, and safe `where created_by is null` backfill. Safe to re-run without destroying existing data.
- **Ordering:** Depends cleanly on `0001`–`0004`; must run strictly after `0004`.
- **PostgreSQL 15+ view check:** `reporter_safe_reports` uses `with (security_invoker = false)` — valid syntax, executes with owner rights while strictly filtering `where reporter_id = auth.uid() or public.is_mod_or_admin_mfa()`.

---

## 3. Critical Critique of the 13 New Regression Tests

File inspected: `tests/phase15-remediation.test.ts`

- **5 tests exercise real runtime security logic:**
  - `verifySameOrigin` rejecting missing `Origin`/`Referer` (`true` runtime check).
  - `verifySameOrigin` rejecting mismatched origin and accepting valid origin/referer (`true` runtime check).
  - `checkRateLimitCore` failing closed when Upstash is absent and `failClosed: true` (`true` runtime check).
  - `checkRateLimitCore` blocking requests past limit and bounding `localBuckets` <= `2000` (`true` runtime check).
  - `extractClientIp` preferring `cf-connecting-ip` / rightmost XFF hop and `hashRateLimitKey` hiding raw IP (`true` runtime check).
- **8 tests are static source/SQL text assertions (`readFileSync` + `.toContain`):**
  - All 6 `DB-01`–`DB-06` SQL tests, the `download-url` test, and the `FE-01` CSP test verify *expected code presence*, **not** live PostgreSQL trigger/RLS behavior, actual HTTP route handler status codes, or browser CSP enforcement.
- **Assessment:** Valuable as drift-prevention regression guards, **insufficient alone** to prove live database or browser security. Live Staging PostgreSQL negative RLS tests (with buyer, seller, moderator, admin accounts) and Chromium CSP verification remain mandatory before Production.

---

## 4. Newly Discovered Vulnerabilities / Gaps

| ID | Severity | Affected File | Exact Issue & Impact | Recommended Fix |
| :--- | :---: | :--- | :--- | :--- |
| **NEW-01** | **LOW** | `apps/web/src/app/dashboard/buyer/offers/page.tsx`, `seller/offers/page.tsx` | UI does not yet select `offers.created_by`, so the `Accept (MFA)` button can still appear on a party's own counteroffer (database `accept_offer_atomic()` securely rejects the call). | Select `created_by` and hide/disable Accept when `created_by === session.userId`. |
| **NEW-02** | **MEDIUM** | `apps/web/src/lib/rate-limit-core.ts` (lines 40–44) | Falls back to hardcoded `"dev-only-rate-limit-salt"` if neither `RATE_LIMIT_SALT` nor `INTERNAL_S2S_SIGNING_KEY` is set — even in `production`. | Throw / fail closed if salt is unset when `NODE_ENV === "production"`. |
| **NEW-03** | **LOW** | `apps/web/src/lib/rate-limit-core.ts` (lines 78–92) | Upstash REST `fetch()` lacks an `AbortSignal.timeout(3000)`. A hanging Redis endpoint stalls auth/API requests indefinitely. | Add `signal: AbortSignal.timeout(3000)`. |
| **NEW-04** | **LOW** | `apps/web/src/modules/auth/actions.ts` (lines 118–124, 183–189) | `registerAction` and `forgotPasswordAction` show `"Too many attempts"` even when `rl.backend === "unavailable"` (unlike `loginAction`). | Surface `"Service temporarily unavailable"` consistently when `rl.backend === "unavailable"`. |

---

## 5. Status of Remaining Phase 15 Findings (Unchanged)

| ID | Severity | Status | Notes |
| :--- | :---: | :---: | :--- |
| **ARCH-02** | MEDIUM | NOT FIXED | Seller analytics `saved_listings` query still sees only self-saves under RLS; `access_requests` lacks `.in("listing_id", ownedIds)`. |
| **AUTH-01** | MEDIUM | NOT FIXED | Dashboard/admin layouts still render empty shells if Supabase env vars are missing in production (no data exposed, mutations blocked). |
| **PAY-01** | MEDIUM | NOT FIXED | `verifyStripeWebhookSignature` keeps only last `v1` signature during key rotation and lacks hex regex check. |
| **PAY-02** | MEDIUM | NOT FIXED | Webhook routes verify signatures honestly but await Staging DB persistence to `webhook_events`. |
| **DOC-01** | MEDIUM | NOT FIXED | `presign-upload` lacks pre-signing ownership check; CSV validator checks first 64 bytes only (no formula-injection guard); R2/ClamAV await Staging setup. |
| **AI-01** | MEDIUM | NOT FIXED | FastAPI endpoints still use raw `request.json()` without Pydantic request schemas, body caps, S2S replay cache, or `503` on unconfigured `/health/ready`. |
| **DB-07** | MEDIUM | NOT FIXED | `subscriptions.plan_code` (`'free_beta'`) vs `subscription_plans.code` (`'free'`, `'seller_business'`) CHECK mismatch. |
| **DB-08** | MEDIUM | NOT FIXED | Unindexed FK columns and missing explicit `REVOKE INSERT, UPDATE, DELETE` on server-managed tables. |
| **L1–L5** | LOW | NOT FIXED | Unused `new-listing-form.tsx`, unpinned Python deps/no `HEALTHCHECK`, unwired `logger.ts`, offline `pnpm audit`, `next lint` deprecation. |

---

## 6. Verification Suite Results (Fresh Re-Run)

| Command | Result | Details |
| :--- | :--- | :--- |
| `python -m unittest discover -s apps\ai-service\tests -v` | **PASS (7/7)** | `0.002s` |
| `pnpm run typecheck` | **PASS (0 errors)** | `@bm/shared` + `@bm/web` |
| `pnpm run lint` | **PASS (0 warnings, 0 errors)** | Next 16 `next lint` deprecation notice |
| `pnpm run test` | **PASS (6/6 suites, 40/40 tests)** | `2.52s` |
| `pnpm run build` | **PASS (45/45 dynamic routes)** | Next.js `15.5.31` |

---

## 7. Final Decision

# **A. Ready for controlled staging security testing.**

**Justification:**
- **0 CRITICAL** issues remain open in code/SQL (`DB-01` and `DB-02` are both **FIXED**).
- **0 unmitigated HIGH privilege-escalation / data-exposure paths** remain open in code/SQL (`DB-03`, `DB-04`, `DB-06`, and `API-01` are **FIXED**; `DB-05` and `API-02`/`AUTH-02` are downgraded to **MEDIUM** after privileged actions, fail-closed prod behavior, bounded buckets, and IP hashing were fixed; `FE-01` code fix is applied and requires live browser confirmation in Staging).
- All remaining items (**Medium/Low**, plus `NEW-01`–`NEW-04`) **must be resolved before Production**, and controlled **Staging security testing** is now specifically warranted to execute real PostgreSQL RLS negative tests (`0001`–`0005`), verify Chromium CSP nonces, test Upstash Redis outages, test live Stripe/Razorpay webhooks, and test R2 + ClamAV EICAR quarantine.

**Explicit Warning:** **NOT ready for Production deployment.**

---

*Re-audit complete. Zero application files modified. Stopped awaiting your approval.*
