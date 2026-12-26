# Phase 16 — Controlled Staging Security Validation Report

**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Date:** 2026-12-24  
**Reviewed Docs:**
- `docs/phase-15-security-audit.md` (`23,748` bytes)
- `docs/phase-15-remediation-report.md` (`8,773` bytes)
- `docs/phase-15.3-independent-security-reaudit.md` (`12,179` bytes)

**Migrations Present (Unmodified):** `0001_initial_schema.sql`, `0002_rls_and_security.sql`, `0003_buyer_features_and_security_fixes.sql`, `0004_admin_trust_ai_monetization_dealroom.sql`, `0005_security_remediation.sql`.

---

## 1. Executive Summary

Phase 16A environment inspection confirmed that **no Staging infrastructure, database credentials, Redis credentials, R2 credentials, email credentials, payment sandbox credentials, or CLI tools (`supabase`, `psql`, `docker`, `clamscan`, `playwright`, `gcloud`) exist in this workspace or environment**. Per Phase 16 rules, all live external validation tests are honestly recorded as **`BLOCKED`**.

Where local, credential-free validation was possible, **real HTTP probes** against `next start` succeeded cleanly (including verifying **`47/47` `<script>` tags carry matching per-request CSP nonces** with zero `'unsafe-inline'`/`'unsafe-eval'`, `private, no-store` on all dashboard/admin routes, and `403` fail-closed CSRF rejection). All baseline checks passed with zero regressions (`7/7` Python, `0` TS errors, `0` ESLint warnings/errors, `40/40` Vitest, `45/45` Next.js dynamic routes built).

**Final Decision:** **C. STAGING SECURITY VALIDATION BLOCKED — infrastructure or credentials missing.**

---

## 2. Staging Infrastructure Inventory (Phase 16A)

- **`.env*` files found:** Only `.env.example` (no `.env`, `.env.local`, `.env.staging`, or `.env.production`).
- **Environment variables checked (names only — zero secret values read or printed):**

| Service | Env Variables | Status |
| :--- | :--- | :---: |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | **UNSET** |
| Upstash Redis | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_SALT` | **UNSET** |
| Cloudflare R2 | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET` | **UNSET** |
| Resend Email | `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS` | **UNSET** |
| Stripe (Test) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | **UNSET** |
| Razorpay (Test) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | **UNSET** |
| AI Service | `OPENAI_API_KEY`, `INTERNAL_S2S_SIGNING_KEY`, `AI_SERVICE_BASE_URL` | **UNSET** |

- **Local Tooling Check:** `supabase` **MISSING**, `psql` **MISSING**, `docker` **MISSING**, `clamscan`/`clamd` **MISSING**, `playwright` **MISSING**, `gcloud` **MISSING**.
- **Desktop Browser Binaries:** Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`: **True**), Edge (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`: **True**). *(No Playwright automation harness installed.)*

---

## 3. Staging Project Identity Confirmation (Phase 16B)

| Test ID | Objective | Expected | Actual | Result | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **16B-01** | Confirm separate Staging Supabase project & project ref | Verified non-prod Staging ref | No Supabase URL/ref configured | **BLOCKED** | Phase 16A env check (`UNSET`) |
| **16B-02** | Confirm Staging backup/snapshot exists before migration | Snapshot verified | No Staging project | **BLOCKED** | Blocked by 16B-01 |
| **16B-03** | Apply migrations `0001`–`0005` to Staging | Clean apply, zero errors | Not applied (stopped per rule) | **BLOCKED** | No DB / CLI available |

*No historical migrations were modified and nothing was applied to Production.*

---

## 4. Database Negative RLS Tests (Phase 16C)

| Test ID | Objective | Expected | Actual | Result | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **16C-01** | Tenant isolation (User A vs User B private data/listings) | Denied by RLS | No live Staging DB | **BLOCKED** | Blocked by 16B-03 |
| **16C-02** | Document security (`scan_status='clean'`, `object_key` tamper) | Rejected by `protect_data_room_document_fields()` | No live Staging DB | **BLOCKED** | Code-level verified in `0005` only |
| **16C-03** | Access requests (`listing_id`, `buyer_id`, `reviewed_by` tamper) | Rejected by `protect_access_request_fields()` | No live Staging DB | **BLOCKED** | Code-level verified in `0005` only |
| **16C-04** | Offers (self-accept counteroffer, immutable terms, concurrency) | Rejected by `accept_offer_atomic()` (`created_by <> auth.uid()`) | No live Staging DB | **BLOCKED** | Code-level verified in `0005` only |
| **16C-05** | Reports & audit logs (`admin_notes` denied, forged action rejected, immutable) | Denied by `listing_reports_mod_read_only` & `log_actor_audit_event()` | No live Staging DB | **BLOCKED** | Code-level verified in `0005` only |
| **16C-06** | Admin MFA `AAL2` & moderator privilege boundaries | Denied at `aal1` / wrong role | No live Staging DB | **BLOCKED** | Unit tested only (`authorization.test.ts`) |

---

## 5. Document Upload & Malware Testing (Phase 16D)

| Test ID | Objective | Expected | Actual | Result | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **16D-01** | Full R2 upload → quarantine → ClamAV scan → clean → signed GET | End-to-end lifecycle passes | R2 & ClamAV unconfigured | **BLOCKED** | `presign-upload`/`download-url` return `503` |
| **16D-02** | EICAR antivirus test file quarantined/blocked | Marked `infected`, download blocked | `clamscan`/`clamd` missing | **BLOCKED** | Phase 16A tooling check |
| **16D-03** | Unauthenticated/CSRF upload & download rejection | `403` without Origin, `401` same-origin unauth | `downloadNoOrigin=403`, `downloadBadOrigin=403`, `downloadSameOriginUnauth=401`, `uploadNoOrigin=403` | **PASS** | Live local HTTP probe (`phase16-probe.mjs`) |

---

## 6. Browser Security, CSP & Header Testing (Phase 16E)

Probed against live local `next start apps/web -H 127.0.0.1 -p 3012` using `scratch/phase16-probe.mjs`:

| Test ID | Objective | Procedure | Expected | Actual | Result | Evidence |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| **16E-01** | CSP header strictness & unique nonce | Two `GET /` requests | `strict-dynamic`, no `unsafe-inline`/`unsafe-eval` in `script-src`, unique nonce | `hasStrictDynamic=true`, `unsafeInline=false`, `unsafeEval=false`, `nonceUniquePerRequest=true` | **PASS** | `task-554.log` |
| **16E-02** | CSP nonce propagation to rendered `<script>` tags | Parse `<script>` tags in `GET /` HTML | All `<script>` tags carry matching nonce | **`47 / 47`** `<script>` tags carry exact matching `nonce="..."`; `htmlHasDataCspNonce=true` | **PASS** | `task-554.log` |
| **16E-03** | Security headers (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `HSTS`, `X-Request-Id`) | Inspect `GET /` headers | All present | `DENY`, `nosniff`, `strict-origin-when-cross-origin`, `hasHsts=true`, `hasRequestId=true` | **PASS** | `task-554.log` |
| **16E-04** | Private route caching | `GET /admin`, `/dashboard/seller`, `/dashboard/buyer` | `private, no-store` | All 3 returned `private, no-store, max-age=0` | **PASS** | `task-554.log` |
| **16E-05** | CSRF fail-closed behavior | `POST` without `Origin` to `download-url`, `presign-upload`, `billing/checkout` | `403` | All returned **`403`** | **PASS** | `task-554.log` |
| **16E-06** | Interactive browser hydration & console errors | Automated Playwright Chromium run | Zero CSP/JS console errors | Playwright not installed in workspace | **NOT TESTED** | Phase 16A tooling check |
| **16E-07** | Session expiration & live auth redirect | Browser login/expiry flow against Supabase | Redirect to `/login` | Supabase unconfigured | **BLOCKED** | Phase 16A env check |

---

## 7. Authentication & Rate Limiting Results (Phase 16F)

| Test ID | Objective | Expected | Actual | Result | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **16F-01** | Live Upstash distributed rate limiting | Shared counters across requests | Upstash env vars unset | **BLOCKED** | Phase 16A env check |
| **16F-02** | Production fail-closed when Redis unavailable | `allowed=false, backend="unavailable"` | Confirmed in unit test | **PASS (unit)** | `phase15-remediation.test.ts` |
| **16F-03** | Local fallback bounded eviction & HMAC key hashing | `<= 2000` buckets, non-raw IP hash | Confirmed in unit test | **PASS (unit)** | `phase15-remediation.test.ts` |
| **16F-04** | Live auth brute-force & MFA challenge flow | Throttled & `AAL2` enforced | Supabase unconfigured | **BLOCKED** | Phase 16A env check |

*(Confirmed unchanged per Phase 16 instructions: `NEW-02` hardcoded dev salt fallback, `NEW-03` missing Upstash fetch timeout, and `NEW-04` generic outage message on register/reset remain documented and were **not** silently altered.)*

---

## 8. Payment Webhook Testing (Phase 16G)

| Test ID | Objective | Expected | Actual | Result | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **16G-01** | Unconfigured webhooks fail safely | `503 PROVIDER_NOT_CONFIGURED` | Stripe=`503`, Razorpay=`503` | **PASS** | `task-554.log` |
| **16G-02** | Live Stripe/Razorpay sandbox webhook delivery, replay & dedup | Verified & deduplicated in `webhook_events` | Sandbox secrets & DB absent | **BLOCKED** | Phase 16A env check |
| **16G-03** | HMAC signature unit validation (valid/tampered/expired) | Verified locally | Confirmed in Vitest | **PASS (unit)** | `phases8-12-security.test.ts` |

---

## 9. Backup, Recovery & Staging Performance (Phases 16H & 16I)

| Test ID | Objective | Expected | Actual | Result | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **16H-01** | Staging backup restoration drill | Restored & integrity verified | No Staging Supabase project | **BLOCKED** | Phase 16A env check |
| **16I-01** | DB-backed Staging load test (p50/p95/p99, DB conn) | Measured on Staging infra | No Staging DB/infra | **BLOCKED** | Phase 16A env check |

---

## 10. New Minor Observation Logged During Phase 16

- **[LOW] OBS-01 — `/api/v1/health/ready` returns HTTP `200` when integrations are unconfigured**
  - *Evidence:* `task-554.log` returned `healthReadyStatus: 200` with `{ "status": "ready", "checks": { all false } }`.
  - *Recommendation:* Return HTTP `503` (or `"status": "degraded"`) in production when required dependencies (`supabaseConfigured`, `redisConfigured`) are `false`. *(Not modified in this validation phase.)*

---

## 11. Reassessment of Outstanding Findings

| Finding | Status | Notes |
| :--- | :---: | :--- |
| **DB-05** | **PARTIALLY FIXED** | Privileged audit events blocked; non-privileged event names still accept arbitrary `p_resource_id`. |
| **DB-07** | **NOT FIXED** | `subscriptions.plan_code` (`free_beta`) vs `subscription_plans.code` (`free`, `seller_business`) CHECK mismatch. |
| **DB-08** | **NOT FIXED** | Unindexed FK columns & missing explicit write `REVOKE`s on server-managed tables. |
| **ARCH-02** | **NOT FIXED** | Seller analytics `saved_listings` query only sees self-saves under RLS; `access_requests` lacks `.in()` filter. |
| **AUTH-01** | **NOT FIXED** | Unconfigured admin/dashboard layouts render empty shells instead of `503`. |
| **PAY-01** | **NOT FIXED** | Stripe multi-`v1` signature rotation bug & missing hex regex guard. |
| **PAY-02** | **NOT FIXED** | Webhook `webhook_events` DB deduplication not yet wired. |
| **DOC-01** | **NOT FIXED** | `presign-upload` lacks ownership check; CSV formula-injection guard missing; R2/ClamAV unconfigured. |
| **AI-01** | **NOT FIXED** | FastAPI uses raw `request.json()` without Pydantic schemas, body caps, S2S replay cache, or `503` on unconfigured `/health/ready`. |
| **NEW-01** | **NOT FIXED** | Offer UI doesn't yet hide `Accept (MFA)` on a party's own counteroffer (DB blocks it). |
| **NEW-02** | **NOT FIXED** | `rate-limit-core.ts` falls back to `"dev-only-rate-limit-salt"` if env salts are unset in prod. |
| **NEW-03** | **NOT FIXED** | Upstash `fetch()` lacks `AbortSignal.timeout(3000)`. |
| **NEW-04** | **NOT FIXED** | `registerAction`/`forgotPasswordAction` show generic rate-limit copy when `backend === "unavailable"`. |
| **L1–L5** | **NOT FIXED** | Unused `new-listing-form.tsx`, unpinned Python deps/no `HEALTHCHECK`, unwired `logger.ts`, offline `pnpm audit`, `next lint` deprecation. |

---

## 12. Final Baseline Verification (No Regressions)

| Command | Baseline (Phase 15.3) | Phase 16 Result | Comparison |
| :--- | :---: | :---: | :---: |
| `python -m unittest discover -s apps\ai-service\tests -v` | 7/7 passed (`0.002s`) | **7/7 passed (`0.002s`)** | Match |
| `pnpm run typecheck` | 0 errors | **0 errors** | Match |
| `pnpm run lint` | 0 warnings/errors | **0 warnings/errors** | Match |
| `pnpm run test` | 6/6 suites, 40/40 passed | **6/6 suites, 40/40 passed (`2.23s`)** | Match |
| `pnpm run build` | 45/45 dynamic routes | **45/45 dynamic routes (`Next.js 15.5.31`)** | Match |

*(Note: `python -m unittest` runs cleanly when pointed at `-s apps\ai-service\tests`.)*

---

## 13. Final Decision

# **C. STAGING SECURITY VALIDATION BLOCKED — infrastructure or credentials missing.**

**To unblock Phase 16 live execution:**
1. Provision a dedicated **Staging** Supabase project (clearly separate from Production) and share/configure `apps/web/.env.local` (or CI Staging secrets) for Supabase, Upstash Redis (`+ RATE_LIMIT_SALT`), Cloudflare R2, Resend, Stripe Test, Razorpay Test, and FastAPI S2S signing key.
2. Install/enable `supabase` CLI (or apply `0001`–`0005` via Staging SQL Editor after taking a snapshot), a private ClamAV container, and Playwright Chromium for interactive CSP/hydration testing.
3. Re-run Phase 16C–16I against Staging before any Production readiness review.

*No application code was modified, no migrations were applied, and nothing was deployed. Stopped awaiting your approval.*
