# Phase 15 — Independent Security & Architecture Audit

**Workspace Audited:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Audit Date:** 2026-12-24  
**Scope:** Phases 1–14 (Monorepo, Migrations `0001`–`0004`, Auth/RBAC/MFA, Public Marketplace, Seller/Buyer/Admin Dashboards, Revenue Trust Engine, FastAPI AI Service, Monetization, Private Data Room, Security Hardening, Infrastructure, and Automated Tests).  
**Mode:** **AUDIT ONLY** — no application code was modified, deleted, migrated, or deployed.

---

## 1. Executive Summary

The repository has a clean, maintainable modular monolith architecture (`pnpm` monorepo with Next.js 15 App Router, `@bm/shared`, private FastAPI service, and 31 RLS-enabled PostgreSQL tables). Baseline hygiene is strong: zero XSS sinks, zero `NEXT_PUBLIC_` secret leaks, zero escrow/raw-card storage, immutable audit/NDA/document-access triggers, and honest `503` boundaries on unconfigured external providers.

However, source-level inspection revealed **2 CRITICAL**, **7 HIGH**, **7 MEDIUM**, **5 LOW**, and **3 INFORMATIONAL** findings. Most notably, two missing PostgreSQL `BEFORE UPDATE` triggers allow sellers to bypass ClamAV `scan_status` gating and mutate `access_requests` fields, and `accept_offer_atomic()` allows a party to self-accept their own counteroffer because `offers` lacks a `created_by` column.

| Severity | Count |
| :--- | :---: |
| **CRITICAL** | 2 |
| **HIGH** | 7 |
| **MEDIUM** | 7 |
| **LOW** | 5 |
| **INFORMATIONAL** | 3 |

**Staging Readiness Verdict:** **NOT READY FOR STAGING** until the 2 CRITICAL and 7 HIGH findings are fixed (and live Staging credentials + negative RLS tests are executed after remediation).

---

## 2. Architecture Findings (Audit 1)

- **[LOW] ARCH-01 — Unused legacy listing form (`Verified`)**
  - *Affected:* `apps/web/src/components/dashboard/new-listing-form.tsx`
  - *Exact issue:* Superseded by the 8-step `listing-wizard.tsx`; `createListingDraftAction` remains as a thin wrapper.
  - *Impact:* Minor maintenance drift and duplicated form markup.
  - *Recommended fix:* Remove `new-listing-form.tsx` after confirming zero imports.
- **[MEDIUM] ARCH-02 — Seller analytics `saved_listings` mismatch (`Verified`)**
  - *Affected:* `apps/web/src/app/dashboard/seller/analytics/page.tsx` (lines 40–50)
  - *Exact issue:* Queries `saved_listings` directly as seller, but RLS policy `saved_listings_own_read` restricts `SELECT` to `user_id = auth.uid()`. Also queries `access_requests` without `.in("listing_id", ownedIds)`.
  - *Impact:* Sellers never see real buyer save counts (only self-saves), and multi-role buyer/seller accounts may skew `access_requests` totals.
  - *Recommended fix:* Expose a `SECURITY DEFINER` aggregate RPC returning per-listing counts strictly for listings owned by `auth.uid()`, and filter `access_requests` explicitly by owned listing IDs.
- **[INFORMATIONAL] ARCH-03 — Clean monorepo separation (`Verified`)**
  - Clear boundaries between `apps/web`, `packages/shared`, `apps/ai-service`, `supabase/migrations`, `infrastructure/`, and `tests/`. No circular dependencies or unnecessary heavy JS dependencies observed.

---

## 3. Database Security Findings (Audit 2 — Migrations `0001`–`0004`)

All **31 tables** (`0001`: 20, `0003`: 2, `0004`: 9) have `ENABLE ROW LEVEL SECURITY`. However, inspecting the *actual policies and triggers* uncovered critical gaps:

- **[CRITICAL] DB-01 — Listing owners can bypass ClamAV malware scanning (`Verified`)**
  - *Affected:* `supabase/migrations/0002_rls_and_security.sql` (lines 331–333, `data_room_docs_owner_delete`)
  - *Exact issue:* Grants `FOR UPDATE USING (is_listing_owner(listing_id)) WITH CHECK (is_listing_owner(listing_id))` with no trigger protecting `scan_status`, `object_key`, `mime_type`, `size_bytes`, `sha256_checksum`, `uploaded_by`, or `scanned_at`.
  - *Impact:* A malicious seller can call PostgREST directly to set `scan_status = 'clean'` on an unscanned/infected file or hijack `object_key`, exposing buyers to malware or unintended file reads.
  - *Recommended fix:* Add `trg_protect_data_room_document_fields` allowing owners to mutate only `deleted_at` (soft delete); reserve all other columns strictly for `service_role`.
- **[CRITICAL] DB-02 — Listing owners can tamper with `access_requests` immutable fields (`Verified`)**
  - *Affected:* `supabase/migrations/0002_rls_and_security.sql` (lines 350–352, `access_requests_owner_review`)
  - *Exact issue:* Owner `UPDATE` policy has no trigger locking `listing_id`, `buyer_id`, `message`, or `reviewed_by`.
  - *Impact:* A seller can alter `buyer_id`, reassign `listing_id` across owned listings, or forge `reviewed_by` to an administrator UUID.
  - *Recommended fix:* Add `protect_access_request_fields()` trigger enforcing immutable `listing_id`/`buyer_id`/`message` and pinning `reviewed_by = auth.uid()`.
- **[HIGH] DB-03 — Counteroffer self-acceptance bug (`Verified`)**
  - *Affected:* `supabase/migrations/0003_buyer_features_and_security_fixes.sql` (lines 206–215, `accept_offer_atomic`)
  - *Exact issue:* `offers` lacks a `created_by` column. When `status = 'countered'`, either `buyer_id` or `seller_id` can accept — allowing the party who **wrote** the counteroffer to accept their own terms.
  - *Impact:* Unauthorized deal creation and flipping listing status to `under_offer` without counterparty consent.
  - *Recommended fix:* Add `created_by uuid not null` (enforced `created_by = auth.uid()` on insert RLS) and require `v_offer.created_by <> v_uid` in `accept_offer_atomic()`.
- **[HIGH] DB-04 — Reporters can read private `admin_notes` on `listing_reports` (`Verified`)**
  - *Affected:* `supabase/migrations/0004_admin_trust_ai_monetization_dealroom.sql` (lines 47–64)
  - *Exact issue:* Policy `listing_reports_read_own_or_mod` permits `SELECT` on the base table where `reporter_id = auth.uid()`. `reporter_safe_reports` hides `admin_notes` only if callers choose to query the view.
  - *Impact:* Disclosure of internal moderator investigation notes to reporters querying `listing_reports` directly.
  - *Recommended fix:* Run `REVOKE SELECT (admin_notes, assigned_to) ON public.listing_reports FROM anon, authenticated;` and enforce view-based reads for reporters.
- **[HIGH] DB-05 — Authenticated users can forge privileged action names in `audit_logs` (`Verified`)**
  - *Affected:* `supabase/migrations/0003_buyer_features_and_security_fixes.sql` (lines 284–318, `log_actor_audit_event`)
  - *Exact issue:* Granted to `authenticated` with arbitrary `p_action` and `p_metadata`. While `actor_id` is pinned to `auth.uid()`, any user can inject forged entries like `admin.user_status_suspended` or flood immutable audit storage.
  - *Impact:* Audit-log pollution, alert fatigue, and false forensic trails.
  - *Recommended fix:* Restrict `p_action` via explicit allowlist or revoke `authenticated` execute and log strictly via `service_role` and domain `SECURITY DEFINER` RPCs.
- **[HIGH] DB-06 — Missing `SET search_path = public` on trigger/helper functions (`Verified`)**
  - *Affected:* `0002` (`current_aal_level`, `protect_profile_fields`, `protect_listing_fields`, `deny_mutation`), `0003` (`protect_offer_fields`, `protect_deal_fields`), `0001` (`set_updated_at`)
  - *Exact issue:* Functions omit pinned `set search_path = public`. Also checks use `current_setting('role', true)` rather than explicitly combining with `auth.role()`.
  - *Impact:* Hardening gap against search-path hijacking if future database roles receive schema `CREATE` privileges.
  - *Recommended fix:* Add `set search_path = public` to all PostgreSQL functions and confirm standard Supabase `public` schema privileges.
- **[MEDIUM] DB-07 — `subscriptions.plan_code` vs `subscription_plans.code` CHECK mismatch (`Verified`)**
  - *Affected:* `0001_initial_schema.sql` (line 461) vs `0004_admin_trust_ai_monetization_dealroom.sql` (line 151)
  - *Exact issue:* `subscriptions` permits `'free_beta'` and omits `'seller_business'`; `subscription_plans` uses `'free'` and includes `'seller_business'`.
  - *Impact:* Future foreign-key/billing reconciliation failures.
  - *Recommended fix:* Align both CHECK constraints in migration `0005`.
- **[MEDIUM] DB-08 — Missing FK indexes & explicit write revokes (`Verified`)**
  - *Affected:* `0001`–`0004`
  - *Exact issue:* Unindexed FK columns (`business_verifications.requested_by`, `listing_reports.reporter_id`, `ai_valuations.requested_by`, `commission_records.seller_id`, `billing_transactions.user_id`, `featured_placements.listing_id`) and missing explicit `REVOKE INSERT, UPDATE, DELETE` on server-managed tables (`webhook_events`, `billing_transactions`, `commission_records`, `featured_placements`, `ai_valuations`).
  - *Impact:* Slower cascade deletes/queries at scale and reliance solely on RLS default-deny without defense-in-depth grants.
  - *Recommended fix:* Add indexes and explicit `REVOKE` statements in migration `0005`.

---

## 4. Authentication Findings (Audit 3)

- **[MEDIUM] AUTH-01 — Fail-open empty shells when Supabase env vars are missing (`Verified`)**
  - *Affected:* `apps/web/src/app/admin/layout.tsx` (lines 18–56), `dashboard/seller/layout.tsx`, `dashboard/buyer/layout.tsx`
  - *Exact issue:* If `NEXT_PUBLIC_SUPABASE_URL`/`ANON_KEY` are accidentally cleared, layouts render empty UI shells instead of failing closed.
  - *Impact:* If misconfigured in Production, unauthenticated visitors see the Admin/Seller/Buyer shell (no real data leaks because DB is absent, and mutations remain blocked).
  - *Recommended fix:* Fail closed (`503` / error boundary) when `NODE_ENV === "production"` and Supabase config is missing.
- **[HIGH] AUTH-02 — Spoofable IP extraction & unhashed rate-limit key (`Verified`)**
  - *Affected:* `apps/web/src/modules/auth/actions.ts` (lines 32–36, `getClientIpHash`)
  - *Exact issue:* Uses raw first value of `x-forwarded-for` (client-spoofable unless strictly overwritten by edge proxy) and does not actually hash the IP.
  - *Impact:* Attackers could bypass IP-based auth rate limits and store unhashed IP strings inside Redis keys.
  - *Recommended fix:* Read platform-verified headers (`cf-connecting-ip` / `x-real-ip`) and HMAC-SHA256 hash with a server salt.
- **[INFORMATIONAL] AUTH-03 — Sound SSR core (`Verified`)**
  - Uses `@supabase/ssr` with `HttpOnly`, `SameSite=Lax`, `Secure` in production, server-verified `auth.getUser()`, non-leaking error messages, open-redirect check, and `user_roles` table lookup (not client metadata). Interactive TOTP QR enrollment UI is not yet built.

---

## 5. API Security Findings (Audit 4)

- **[HIGH] API-01 — `verifySameOrigin()` fails open; download route omits CSRF & UUID checks (`Verified`)**
  - *Affected:* `apps/web/src/lib/csrf.ts` (line 9), `apps/web/src/app/api/v1/documents/[docId]/download-url/route.ts`
  - *Exact issue:* `if (!origin) return true;` bypasses CSRF check when `Origin` is stripped. `download-url` omits `verifySameOrigin()`, Zod UUID validation on `docId`, and rate limiting.
  - *Impact:* Weakened CSRF protection on cookie-authenticated `POST` APIs and unvalidated route params once R2 is wired.
  - *Recommended fix:* Check `Origin` with `Referer` fallback and reject requests lacking both on browser cookie mutations; add UUID Zod check and rate limiting to `download-url`.
- **[HIGH] API-02 — Rate limiter unbounded in-memory fallback & fail-open behavior (`Verified`)**
  - *Affected:* `apps/web/src/lib/rate-limit.ts` (lines 10–76)
  - *Exact issue:* Expired buckets in `localBuckets` are never pruned (memory leak under spray traffic), per-instance state is not shared across serverless instances, and Upstash failures fall through silently.
  - *Impact:* Rate limits become ineffective during Upstash outages or across scaled Vercel lambdas.
  - *Recommended fix:* Add max-size/TTL eviction to the dev fallback and fail closed in production on auth/high-cost routes if Redis is unreachable.
- **[MEDIUM] API-03 — Missing request body size caps on API routes (`Verified`)**
  - *Affected:* `apps/web/src/app/api/v1/webhooks/stripe/route.ts`, `razorpay/route.ts`, `documents/presign-upload/route.ts`
  - *Exact issue:* `await request.text()` / `await request.json()` run without an explicit byte-length guard.
  - *Impact:* Potential memory exhaustion from oversized payloads (beyond platform defaults).
  - *Recommended fix:* Reject payloads exceeding route-specific byte limits (`content-length` check + bounded stream read).

---

## 6. Payment & Webhook Security Findings (Audit 5)

- **[MEDIUM] PAY-01 — Stripe multi-`v1` signature rotation bug & missing hex guard (`Verified`)**
  - *Affected:* `apps/web/src/modules/verification/webhooks.ts` (lines 16–37)
  - *Exact issue:* `Object.fromEntries(...)` overwrites duplicate `v1` keys during Stripe webhook secret rotation, checking only the last signature. Hex format is not validated prior to `Buffer.from(..., "hex")`.
  - *Impact:* Legitimate webhooks could fail during key rotation windows; malformed signatures rely on length mismatch instead of explicit validation.
  - *Recommended fix:* Collect all `v1` signatures into an array, validate `/^[0-9a-f]{64}$/i`, and accept if any matches via `timingSafeEqual`.
- **[MEDIUM] PAY-02 — Webhook `webhook_events` deduplication not yet wired (`Verified`)**
  - *Affected:* `apps/web/src/app/api/v1/webhooks/stripe/route.ts`, `razorpay/route.ts`
  - *Exact issue:* Signature check runs honestly, then returns `verified_awaiting_db_sync` without inserting into `webhook_events` (Razorpay lacks a signed timestamp header, making DB deduplication via `X-Razorpay-Event-Id` mandatory for replay protection).
  - *Impact:* Cannot process live billing/revenue events or prevent replays until Staging credentials and service-role persistence are wired.
  - *Recommended fix:* Persist `(provider, external_event_id)` in `webhook_events` atomically before dispatching processing.

---

## 7. Document Security Findings (Audit 6)

- **See DB-01 (CRITICAL)** — `data_room_documents` update trigger missing (`scan_status` bypass).
- **[MEDIUM] DOC-01 — Incomplete R2 routes & CSV formula injection risk (`Verified`)**
  - *Affected:* `apps/web/src/modules/data-room/storage.ts`, `api/v1/documents/presign-upload/route.ts`, `download-url/route.ts`
  - *Exact issue:* Both R2 routes honestly return `503` (zero mock URLs), but `presign-upload` does not yet verify listing ownership before the `503` boundary. `validateFileMagicBytes` inspects only the first 64 bytes of CSVs and does not guard against Excel formula injection (`=`, `+`, `-`, `@`).
  - *Impact:* Formula injection risk when reviewers open exported/uploaded CSVs in spreadsheet apps.
  - *Recommended fix:* Add ownership check before signing, wire AWS SDK S3 presigning + self-hosted ClamAV worker in Staging, and warn/sanitize formula-leading CSV cells.

---

## 8. AI Security Findings (Audit 7 — FastAPI)

- **[MEDIUM] AI-01 — Missing Pydantic request models, body size caps & S2S replay cache (`Verified`)**
  - *Affected:* `apps/ai-service/app/main.py` (lines 33–104)
  - *Exact issue:* Endpoints parse raw `await request.json()` without Pydantic input validation, omit max request body size checks, lack seen-signature nonce tracking inside the 300s HMAC replay window, discard `redact_pii(description)` (`_ = ...`), and return HTTP `200` on `/health/ready` even when `s2s_configured` is `False`.
  - *Impact:* Malformed inputs can raise HTTP 500; signed S2S payloads could be replayed within 5 minutes; accidental deployment without `INTERNAL_S2S_SIGNING_KEY` appears healthy to readiness probes.
  - *Recommended fix:* Add strict Pydantic request/response schemas, body-size middleware, Redis-backed S2S nonce replay check, wire redacted text into any future OpenAI call, and return `503` on `/health/ready` when required keys are missing.
- **[INFORMATIONAL] AI-02 — Redaction regex coverage (`Verified`)**
  - *Affected:* `apps/ai-service/app/core/redaction.py`
  - *Details:* Covers emails, phone-like strings, PAN, SSN, and `sk_`/`rk_`/`pk_`/`rzp_` keys. Expand to cover IBAN/bank-account/card Luhn patterns before sending free-text documents to OpenAI.

---

## 9. Frontend & Infrastructure Findings (Audits 8 & 9)

- **[HIGH] FE-01 — CSP nonce mismatch risks blocking static page hydration in Production (`Verified` code / `Suspected` runtime)**
  - *Affected:* `apps/web/src/lib/supabase/middleware.ts` (lines 7–24), `apps/web/src/app/layout.tsx`
  - *Exact issue:* Production emits `script-src 'self' 'nonce-<random>' 'strict-dynamic'`, but `layout.tsx` does not dynamically read `headers()` (`x-nonce`), so Next.js static prerendered pages (`○ /`, `○ /pricing`, `○ /how-it-works`, etc.) may emit inline bootstrap scripts without a matching nonce.
  - *Impact:* Blank or non-interactive static pages in strict browsers in Production.
  - *Recommended fix:* Dynamically read `x-nonce` via `headers()` in `layout.tsx` (forcing dynamic rendering where nonces apply) and verify in a real production browser build against Staging.
- **[LOW] INF-01 — Dockerfile & Python dependency pinning (`Verified`)**
  - *Affected:* `infrastructure/cloud-run/Dockerfile`, `apps/ai-service/requirements.txt`
  - *Exact issue:* Floating `>=` version ranges, no base image SHA256 digest pin, and no `HEALTHCHECK` directive.
  - *Recommended fix:* Pin exact versions/hashes and add `HEALTHCHECK` against `/health/live`.
- **[LOW] INF-02 — Structured logger not yet wired (`Verified`)**
  - *Affected:* `apps/web/src/lib/logger.ts`
  - *Exact issue:* Helper is implemented and scrubs sensitive keys, but is not yet imported inside API routes or server actions.
  - *Recommended fix:* Emit structured `request_id` error logs inside catch blocks across API routes and Server Actions.
- **[LOW] INF-03 — `pnpm audit` blocked by offline sandbox (`Verified`)**
  - *Exact issue:* Outbound registry access is unavailable in the sandbox, so live CVE scanning could not be executed locally.
  - *Recommended fix:* Run `pnpm audit --audit-level=high` and `pip-audit` inside GitHub Actions CI before Staging/Production promotion.
- **[LOW] INF-04 — `next lint` deprecation warning (`Verified`)**
  - *Exact issue:* Next.js 15.5 warns `next lint` will be removed in Next.js 16.
  - *Recommended fix:* Migrate lint script to ESLint CLI during next maintenance pass.

---

## 10. Testing Results (Audit 10 — Independently Re-Run)

| Command | Result | Duration / Notes |
| :--- | :--- | :--- |
| `python -m unittest discover -s apps\ai-service\tests -v` | **PASS (7/7)** | `0.001s` — covers PII redaction, prompt-injection flag, S2S HMAC, estimate-only valuation, DD fact/claim separation, NL search, 4-listing cap |
| `pnpm run typecheck` | **PASS (0 errors)** | `@bm/shared` + `@bm/web` strict TS |
| `pnpm run lint` | **PASS (0 warnings/errors)** | Deprecation notice for `next lint` in Next 16 |
| `pnpm run test` | **PASS (5 suites, 27/27 tests)** | `2.18s` — `authorization`, `marketplace-and-rls`, `validation`, `phase6-7-security`, `phases8-12-security` |
| `pnpm run build` | **PASS (45/45 routes)** | Next.js `15.5.31` clean compile & trace |

**Critical Evaluation of Test Depth:**
- Unit tests genuinely verify pure security helpers (HMAC signatures, magic bytes, MFA policy booleans, Zod bounds, state machines, SQL text presence of RLS/triggers).
- **What tests do NOT yet cover:** Real PostgreSQL execution of migrations `0001`–`0004`, live negative RLS attacks across two real authenticated Supabase accounts (which would have caught **DB-01**, **DB-02**, **DB-03**, **DB-04**, **DB-05**), browser-level CSP nonce verification (**FE-01**), FastAPI HTTP integration tests (`TestClient`), live webhook delivery, live ClamAV EICAR scan, or DB-backed load testing.

---

## 11. Incomplete Integrations (Awaiting Staging Credentials / Implementation)

1. **Supabase Staging/Prod:** No live project connected; migrations `0001`–`0004` not yet applied anywhere.
2. **TOTP MFA Enrollment UI:** `mfa.listFactors()` count is displayed; interactive QR enrollment & challenge flow not yet built.
3. **Upstash Redis:** REST integration coded; no live Redis configured.
4. **Resend Transactional Email:** Documented & env-templated; sending adapter not yet coded/connected.
5. **Stripe & Razorpay Connectors/Webhooks:** Signature verifiers tested; live OAuth/API pull sync, `webhook_events` DB deduplication, and hosted checkout sessions await Staging credentials.
6. **Cloudflare R2 & Self-Hosted ClamAV Worker:** Storage guard logic tested; AWS SDK S3 presigning and ClamAV container worker await Staging setup.
7. **OpenAI Structured Enrichment:** FastAPI runs deterministic intelligence cleanly; live OpenAI SDK call awaits `OPENAI_API_KEY`.
8. **CI/CD & CVE Scanning:** GitHub Actions workflows (`pnpm audit`, `pip-audit`, CodeQL/Semgrep) not yet added.

---

## 12. Actionable Summary (A–E)

### A. Critical Issues — Fix Immediately
1. **DB-01:** Add `BEFORE UPDATE` trigger locking `data_room_documents` immutable/scan fields (`scan_status`, `object_key`, `size_bytes`, `sha256_checksum`).
2. **DB-02:** Add `BEFORE UPDATE` trigger protecting `access_requests` immutable fields (`listing_id`, `buyer_id`, `message`, `reviewed_by`).

### B. High-Priority Issues
3. **DB-03:** Add `offers.created_by` and block counteroffer self-acceptance in `accept_offer_atomic()`.
4. **DB-04:** Revoke direct `SELECT` on `listing_reports.admin_notes` and `assigned_to` from `anon`/`authenticated`.
5. **DB-05:** Allowlist or revoke `log_actor_audit_event()` from `authenticated` to prevent forged audit action names.
6. **DB-06:** Pin `SET search_path = public` on all remaining PostgreSQL helper/trigger functions.
7. **FE-01:** Wire `x-nonce` dynamically into `layout.tsx` (or scope strict-dynamic carefully) and verify static/dynamic pages in a real browser.
8. **API-01:** Tighten `verifySameOrigin()` (no fail-open on missing origin) and add CSRF/UUID/rate-limit to `download-url`.
9. **API-02 & AUTH-02:** Cap/evict rate-limit fallback map, fail closed in production on Redis outages, hash client IPs with server salt, and prefer edge-verified IP headers.

### C. Medium-Priority Improvements
- **ARCH-02:** Fix seller analytics `saved_listings` count via owner-scoped RPC and explicit `.in()` filter on `access_requests`.
- **AUTH-01:** Fail closed (`503`) in Production when Supabase config is missing.
- **PAY-01 / PAY-02:** Check all Stripe `v1` signatures + hex regex + body caps + `webhook_events` dedup.
- **DOC-01:** Add listing ownership check to `presign-upload` and CSV formula injection protection.
- **AI-01:** Add Pydantic request schemas, body caps, S2S replay cache, and return `503` on unconfigured `/health/ready`.
- **DB-07 / DB-08:** Align `subscriptions.plan_code` CHECK with `subscription_plans.code`; add FK indexes and explicit `REVOKE`s.

### D. Features Still Needing Live Integration
- Supabase Staging/Prod + TOTP MFA enrollment UI + live negative RLS suite.
- Upstash Redis, Resend email, Stripe/Razorpay OAuth & webhooks, Cloudflare R2 S3 SDK presigning, self-hosted ClamAV worker, OpenAI API enrichment, GitHub Actions CI + CVE scanning, Cloud Run deployment.

### E. Is the Project Ready for Staging?
**NO — Remediate first.** Complete **A (2 Critical)** and **B (7 High)** in a focused remediation sprint (migration `0005` + middleware/API/rate-limit fixes + real FastAPI/Vitest tests), then promote to **Staging** for live RLS, MFA `AAL2`, webhook, R2, ClamAV, and browser CSP testing.

---

*Audit completed. No application code was modified. Waiting for your approval to begin remediation.*
