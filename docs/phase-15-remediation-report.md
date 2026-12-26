# Phase 15.2 — Security Remediation Report

**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Date:** 2026-12-24  
**Source Audit:** [phase-15-security-audit.md](phase-15-security-audit.md)  
**Scope:** Remediate **all 2 CRITICAL** and **all 7 HIGH** findings without modifying migrations `0001`–`0004`, without deleting working functionality, and without deploying or applying production migrations.

---

## 1. Findings Fixed

### Critical Findings (2/2 Fixed)

| ID | Issue | Fix Applied |
| :--- | :--- | :--- |
| **DB-01** | Listing owners could `UPDATE` `data_room_documents.scan_status` to `'clean'` or alter `object_key`, bypassing ClamAV quarantine. | Added `protect_data_room_document_fields()` `BEFORE UPDATE` trigger in `0005_security_remediation.sql` locking `listing_id`, `uploaded_by`, `object_key`, `original_filename`, `doc_category`, `mime_type`, `size_bytes`, `sha256_checksum`, `scan_status`, `scanned_at`, and `created_at` unless `is_service_role()`. Also tightened `data_room_docs_owner_insert` to require `scanned_at is null` and `object_key like 'quarantine/<listing_id>/%'`. |
| **DB-02** | Listing owners could mutate `access_requests.listing_id`, `buyer_id`, `message`, or spoof `reviewed_by`. | Added `protect_access_request_fields()` `BEFORE UPDATE` trigger locking `listing_id`, `buyer_id`, `message`, and `created_at`, and requiring `reviewed_by = auth.uid()` whenever `status` or `reviewed_by` changes (unless `is_service_role()`). |

### High Findings (7/7 Fixed)

| ID | Issue | Fix Applied |
| :--- | :--- | :--- |
| **DB-03** | `offers` lacked `created_by`, enabling a counteroffer creator to self-accept via `accept_offer_atomic()`. | Added non-destructive `created_by uuid` column (backfilled, then `NOT NULL`), made it immutable in `protect_offer_fields()`, enforced `created_by = auth.uid()` on insert RLS policies, added `if v_offer.created_by = v_uid then raise exception` inside `accept_offer_atomic()`, and updated `seller/actions.ts` + `buyer/actions.ts` to populate `created_by: session.userId`. |
| **DB-04** | Reporters could query `listing_reports.admin_notes` directly on the base table. | Restricted base-table `SELECT` on `listing_reports` strictly to `public.is_mod_or_admin_mfa()`, revoked `admin_notes`/`assigned_to` from `anon`, and updated `reporter_safe_reports` (`security_invoker = false`) filtered by `reporter_id = auth.uid() or public.is_mod_or_admin_mfa()`. |
| **DB-05** | `log_actor_audit_event()` allowed authenticated users to insert arbitrary forged audit action names. | Replaced `log_actor_audit_event()` with explicit allowlists separated by user actions, moderator/admin MFA `AAL2` actions, and admin MFA `AAL2` actions, plus a `4 KB` metadata size cap (`pg_column_size(v_meta) > 4096`). |
| **DB-06** | Helper/trigger functions omitted pinned `set search_path = public`. | Recreated `set_updated_at`, `current_aal_level`, `is_service_role`, `deny_mutation`, `protect_profile_fields`, `protect_listing_fields`, `protect_deal_fields`, and `protect_offer_fields` (plus new `0005` functions) with pinned `set search_path = public`. |
| **FE-01** | Production CSP `'nonce-...' 'strict-dynamic'` conflicted with static prerendered pages. | Updated `apps/web/src/app/layout.tsx` to `export const dynamic = "force-dynamic"` and dynamically read `x-nonce` via `headers()` without weakening `script-src`. Every route now builds as `ƒ (Dynamic)`. |
| **API-01** | `verifySameOrigin()` failed open when `Origin` was absent; `download-url` skipped CSRF, UUID check, and rate limit. | Made `verifySameOrigin()` fail closed when both `Origin` and `Referer` are missing/malformed. Added `verifySameOrigin()`, `z.string().uuid()` validation, and `checkRateLimit()` to `download-url`, plus `checkRateLimit()` to `presign-upload` and `billing/checkout`. |
| **API-02 & AUTH-02** | Unbounded in-memory rate-limit fallback, fail-open on Upstash outages, and unhashed spoofable `x-forwarded-for`. | Extracted `rate-limit-core.ts`: added TTL pruning & `MAX_LOCAL_BUCKETS = 2000` eviction, fail-closed (`allowed: false, backend: "unavailable"`) when `failClosed` is true (default in `production`), `extractClientIp()` preferring `cf-connecting-ip` / `x-real-ip` / rightmost proxy hop, and HMAC-SHA256 `hashRateLimitKey()` wired into `auth/actions.ts`. |

---

## 2. Exact Files Created & Modified

- **New Migration (migrations `0001`–`0004` untouched):**
  - `supabase/migrations/0005_security_remediation.sql`
- **Modified Application Files:**
  - `apps/web/src/app/layout.tsx`
  - `apps/web/src/lib/csrf.ts`
  - `apps/web/src/lib/rate-limit.ts`
  - `apps/web/src/lib/rate-limit-core.ts` *(new pure testable module)*
  - `apps/web/src/modules/auth/actions.ts`
  - `apps/web/src/modules/seller/actions.ts`
  - `apps/web/src/modules/buyer/actions.ts`
  - `apps/web/src/app/api/v1/documents/[docId]/download-url/route.ts`
  - `apps/web/src/app/api/v1/documents/presign-upload/route.ts`
  - `apps/web/src/app/api/v1/billing/checkout/route.ts`
- **Tests & Docs:**
  - `tests/phase15-remediation.test.ts` *(new — 13 tests)*
  - `supabase/README.md`
  - `docs/phase-15-remediation-report.md` *(this report)*

---

## 3. Verification & Test Results

| Command | Result | Notes |
| :--- | :--- | :--- |
| `python -m unittest discover -s apps\ai-service\tests -v` | **PASS (7/7)** | `0.002s` |
| `pnpm run typecheck` | **PASS (0 errors)** | `@bm/shared` + `@bm/web` |
| `pnpm run lint` | **PASS (0 warnings, 0 errors)** | Deprecation notice for `next lint` in Next 16 |
| `pnpm run test` | **PASS (6/6 suites, 40/40 tests)** | Includes 13 new Phase 15.2 regression tests |
| `pnpm run build` | **PASS (45/45 dynamic routes)** | Next.js `15.5.31` clean build |

**Note on Test Coverage Depth:** Automated tests verify pure helpers (CSRF fail-closed, rate-limit fail-closed & bounded eviction, IP preference & HMAC hashing) and static SQL invariants in `0005`. **Live PostgreSQL execution tests** against two real Supabase accounts have **not** been run yet (no Staging instance connected).

---

## 4. Findings Not Fixed in This Sprint & Reasons

Per scope, Phase 15.2 targeted all **Critical** and **High** findings. The following **Medium / Low** items remain queued for the next hardening sprint / Staging setup:

- **ARCH-02 (Medium):** Seller analytics `saved_listings` count RPC + explicit `.in("listing_id", ownedIds)` filter on `access_requests`.
- **AUTH-01 (Medium):** Fail-closed `503` when `NODE_ENV === "production"` and Supabase env vars are missing.
- **PAY-01 / PAY-02 (Medium):** Multi-`v1` Stripe signature array check, hex validation, webhook body size cap, and DB `webhook_events` deduplication.
- **DOC-01 (Medium):** Listing ownership check inside `presign-upload` before signing, AWS SDK S3 presigning, ClamAV worker container, and CSV formula-injection neutralization.
- **AI-01 (Medium):** Strict Pydantic request schemas, body-size cap, S2S nonce replay cache, and `503` on unconfigured `/health/ready` in `apps/ai-service`.
- **DB-07 / DB-08 (Medium):** Align `subscriptions.plan_code` CHECK with `subscription_plans.code`; add FK indexes and explicit `REVOKE INSERT, UPDATE, DELETE` on server-managed tables.
- **L1–L5 (Low):** Remove unused `new-listing-form.tsx`, pin Python dependencies + Dockerfile `HEALTHCHECK`, wire `logger.ts`, run `pnpm audit` / `pip-audit` in CI, migrate off `next lint`.

---

## 5. Remaining Risks & Audit Readiness

- **Live DB Verification Required:** Migration `0005` has not been executed against PostgreSQL yet; apply `0001`–`0005` to a **Staging** project and run negative RLS penetration tests across real buyer/seller/moderator/admin accounts.
- **Browser CSP Verification:** Verify in a real Chromium browser against `next start` / Staging that dynamically injected nonces hydrate all client components without console CSP violations.
- **Missing Live Services:** Upstash Redis, Resend, Stripe/Razorpay live webhooks, Cloudflare R2, self-hosted ClamAV, OpenAI, and interactive TOTP QR enrollment UI remain unconfigured.
- **Note on `is_service_role()`:** In standard Supabase deployments, `service_role` sets PostgreSQL `current_setting('role', true) = 'service_role'`. Verify in Staging that no PostgREST role escalation can occur.

**Ready for Follow-Up Independent Audit?** **YES (Code & SQL Remediation Level)** — all 2 Critical and 7 High findings from Phase 15 are remediated in code and `0005_security_remediation.sql` with passing tests and clean production build. **Still NOT ready for Production deployment** until Medium items, live Staging RLS/MFA/CSP/ClamAV/webhook verification, and legal reviews are complete.

---

*Stopped cleanly awaiting your approval before any follow-up remediation or Staging deployment.*
