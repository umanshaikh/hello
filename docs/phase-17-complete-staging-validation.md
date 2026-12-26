# Phase 17 — Complete Staging Infrastructure & Security Validation Report

**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Date:** 2026-12-26  
**Final Verdict:** **D. PARTIALLY VALIDATED — SOME TESTS PASSED, OTHERS BLOCKED.**

> No Production credentials were used, no migrations were applied, no application code was modified, and no deployments were executed.

---

## 1. Executive Summary

- **Newly Completed & Verified Locally (Playwright Chromium `161.0.8219.4`):** **Real browser-engine security & React hydration validation** across **13 routes** passed with **`0` CSP violations**, **`0` console errors**, **`0` uncaught page errors**, **`13/13` unique cryptographic nonces** (no `'unsafe-inline'`/`'unsafe-eval'` in `script-src`), and confirmed interactive client hydration on the 8-step Listing Wizard (`Step 1 of 8` → `Step 2 of 8`). **`FE-01` is now verified `FIXED` in Chromium.**
- **Local HTTP Boundary Validation:** Strict fail-closed CSRF (`403` on missing/mismatched `Origin`), unauthenticated API rejection (`401`), unconfigured webhook safety (`503`), and `private, no-store, max-age=0` headers on `/dashboard/*` and `/admin/*` all passed.
- **Baseline Regression Suite:** Python **`7/7`**, TypeScript **`0` errors**, ESLint **`0` warnings/errors**, Vitest **`6/6` suites (`40/40`)**, Next.js production build **`45/45` dynamic routes**.
- **Blocked (External Staging Infrastructure Missing):** Live Supabase Staging RLS testing (`0001`–`0005`), PostgreSQL client (`psql`/`pg_dump`/`pg_restore`), Docker Desktop/WSL2 + ClamAV EICAR scan, Upstash Redis distributed rate limiting, Cloudflare R2 upload/download, Stripe/Razorpay test webhooks, backup restoration drill, and DB-backed load testing.

---

## 2. Step 1 — Local Browser Security (Playwright Chromium `161.0.8219.4`)

Executed via `scratch/phase17-browser-security.mjs` against `node apps\web\node_modules\next\dist\bin\next start apps\web -H 127.0.0.1 -p 3014`:

| Route | HTTP | Nonce | `strict-dynamic` | `unsafe-inline` Script | `X-Frame-Options` | `nosniff` | `X-Request-Id` | CSP Violations | Cache-Control |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `/` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-cache, no-store, max-age=0, must-revalidate` |
| `/explore` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-cache, no-store, max-age=0, must-revalidate` |
| `/categories/saas` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-cache, no-store, max-age=0, must-revalidate` |
| `/how-it-works` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-cache, no-store, max-age=0, must-revalidate` |
| `/pricing` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-cache, no-store, max-age=0, must-revalidate` |
| `/login` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-cache, no-store, max-age=0, must-revalidate` |
| `/register` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-cache, no-store, max-age=0, must-revalidate` |
| `/dashboard/seller` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-store, max-age=0` |
| `/dashboard/seller/listings/new` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-store, max-age=0` |
| `/dashboard/buyer` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-store, max-age=0` |
| `/dashboard/buyer/saved` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-store, max-age=0` |
| `/admin` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-store, max-age=0` |
| `/admin/audit-logs` | 200 | Yes | Yes | No | `DENY` | Yes | Yes | **0** | `private, no-store, max-age=0` |

- **Unique nonces across 13 routes:** `13` (fresh nonce per request).
- **Console errors:** `0` · **Page errors:** `0` · **CSP violations:** `0`.
- **Interactive hydration check (`/dashboard/seller/listings/new`):** Clicked `"Next step"` → transitioned from `Step 1 of 8` to `Step 2 of 8` cleanly (**PASS**).
- **API / CSRF / Auth / Health checks:**
  - `POST /api/v1/documents/.../download-url` (no `Origin`): **`403`** (**PASS**)
  - `POST /api/v1/documents/.../download-url` (`Origin: https://evil.example`): **`403`** (**PASS**)
  - `POST /api/v1/documents/.../download-url` (same-origin, unauth): **`401`** (**PASS**)
  - `POST /api/v1/documents/presign-upload` (no `Origin`): **`403`** (**PASS**)
  - `POST /api/v1/billing/checkout` (no `Origin`): **`403`** (**PASS**)
  - `POST /api/v1/webhooks/stripe`: **`503`** (**PASS** — unconfigured safe failure)
  - `POST /api/v1/webhooks/razorpay`: **`503`** (**PASS** — unconfigured safe failure)
  - `GET /api/v1/health/live`: **`200`** (**PASS**)
  - `GET /api/v1/health/ready`: **`200`** with all 6 dependency flags `false` (`OBS-01` confirmed open).
- **New performance note (`OBS-02`):** Because `layout.tsx` uses `export const dynamic = "force-dynamic"` for per-request CSP nonces, public marketing routes (`/`, `/explore`, `/pricing`, `/how-it-works`) emit `private, no-cache, no-store`, disabling CDN edge caching on public pages. Evaluate a split public/dynamic layout strategy or edge caching after security sign-off.

---

## 3. Steps 2–3 — Local Tooling & Docker/ClamAV Approval Gate

### Installed & Verified
- Node.js `v22.14.0`, pnpm `10.0.0`, Python `3.13.14`
- Supabase CLI `3.8.0` (root devDependency, no project linked)
- Playwright `@playwright/test 1.66.1` + Chromium `161.0.8219.4`

### Missing (Not Installed Automatically — Approval Required)
- **`psql`, `pg_dump`, `pg_restore`:** **MISSING** (installing globally changes system `PATH` or installs a Windows service — requires explicit approval, or approve extracting official portable binaries to a user directory).
- **Docker Desktop / WSL2 (for ClamAV):** **MISSING** — **Not installed automatically.** Before installing, note:
  - *Disk requirement:* ~4–8 GB for Docker Desktop + WSL2 + `clamav/clamav` image and virus signature DB.
  - *Virtualization requirement:* Hardware virtualization (VT-x/AMD-V) enabled in BIOS/UEFI + Windows WSL2 / Virtual Machine Platform feature.
  - *Restart requirement:* Requires at least one Windows reboot after enabling WSL2/Docker Desktop.
- **`clamscan` / ClamAV:** **MISSING** — await Docker Desktop approval to run official `clamav/clamav` container with EICAR test file only (never real malware).

---

## 4. Step 4 — Staging Account & Credential Checklist (User Action Required)

All **17 checked environment variables** remain **`UNSET`**, and only `.env.example` exists (no `.env.local`). Never paste secret values into chat — place them directly in `apps/web/.env.local` (gitignored) or Staging secret managers:

1. **Supabase Staging (`bm-staging`):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` *(confirm `STAGING_PROJECT_REF !== PROD_PROJECT_REF`!)*
2. **Upstash Redis Staging:** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_SALT` *(generate random 32-byte hex)*
3. **Cloudflare R2 Staging:** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`
4. **Resend Staging:** `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`
5. **Stripe Test Mode:** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
6. **Razorpay Test Mode (India eval):** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
7. **FastAPI AI Service (Staging):** `AI_SERVICE_BASE_URL`, `INTERNAL_S2S_SIGNING_KEY` *(random 32-byte hex)*, optional `OPENAI_API_KEY` (low hard spend cap)

---

## 5. Steps 5–11 — External Staging Validation Status

| Step | Validation Area | Result | Blocker |
| :--- | :--- | :---: | :--- |
| **Step 5** | Supabase Staging identity check & migrations `0001`–`0005` | **BLOCKED** | No Staging Supabase project configured |
| **Step 6** | Live negative RLS tests (tenant, docs, access_requests, offers, audit, MFA) | **BLOCKED** | Blocked by Step 5 |
| **Step 7** | R2 quarantine, MIME/magic-bytes, ClamAV EICAR scan, signed GET expiry | **BLOCKED** | R2 credentials & Docker/ClamAV missing |
| **Step 8** | Stripe & Razorpay test-mode webhook delivery, replay & DB dedup | **BLOCKED** | Sandbox credentials & Staging DB missing |
| **Step 9** | Live Upstash distributed rate limits & outage test | **BLOCKED** | Upstash Staging DB missing |
| **Step 10** | Staging backup (`pg_dump`) & restore drill | **BLOCKED** | `pg_dump`/`pg_restore` & Staging DB missing |
| **Step 11** | Gradual DB-backed load testing (RPS, p50/p95/p99, DB connections) | **BLOCKED** | No Staging DB/infra |

---

## 6. Step 12 — `OBS-01` Readiness Endpoint Fix Recommendation (Not Modified Yet)

- **Current behavior:** `GET /api/v1/health/ready` returns HTTP `200` with `{ "status": "ready", "checks": { ...all false } }`.
- **Recommended design (awaiting approval):**
  - Keep `/api/v1/health/live` returning HTTP **`200`** whenever the Node.js event loop responds (no external checks).
  - Change `/api/v1/health/ready` to return HTTP **`503`** (`status: "not_ready"`) when **mandatory** checks fail (`supabaseConfigured` + lightweight ping, `redisConfigured` + ping, `rateLimitSaltConfigured` once `NEW-02` is fixed), while keeping optional checks (`r2`, `stripe`, `razorpay`, `ai`, `resend`) informational only.
  - Apply the same `503` rule to FastAPI `/health/ready` when `INTERNAL_S2S_SIGNING_KEY` is unset.

---

## 7. Step 13 — Outstanding Findings Tracker

| Finding | Status | Notes |
| :--- | :---: | :--- |
| **FE-01** | **FIXED** *(Verified in Chromium 161)* | 13/13 routes passed with `0` CSP violations, `0` console errors, interactive hydration confirmed |
| **DB-01, DB-02, DB-03, DB-04, DB-06** | **FIXED (code/SQL)** / Live DB **NOT VERIFIED** | Awaiting Staging Supabase execution |
| **DB-05** | **PARTIALLY FIXED** | Privileged audit events blocked; non-privileged event names still accept arbitrary `p_resource_id` |
| **DB-07** | **NOT FIXED** | `subscriptions.plan_code` vs `subscription_plans.code` CHECK mismatch |
| **DB-08** | **NOT FIXED** | Missing FK indexes & explicit write `REVOKE`s on server-managed tables |
| **ARCH-02** | **NOT FIXED** | Seller analytics `saved_listings` query only sees self-saves under RLS; `access_requests` missing `.in()` filter |
| **AUTH-01** | **NOT FIXED** | Unconfigured admin/dashboard layouts render empty shells instead of failing closed (`503`) |
| **API-01** | **FIXED** | Verified live via HTTP probe (`403` missing/bad `Origin`, `401` same-origin unauth) |
| **API-02 & AUTH-02** | **PARTIALLY FIXED** | Bounded eviction, fail-closed prod, edge-IP preference & HMAC hashing verified in unit tests; `NEW-02`/`03`/`04` open |
| **PAY-01** | **NOT FIXED** | Stripe multi-`v1` signature rotation bug & missing hex regex guard |
| **PAY-02** | **NOT FIXED** | Webhook `webhook_events` DB deduplication not yet wired |
| **DOC-01** | **NOT FIXED** | `presign-upload` lacks ownership check; CSV formula-injection guard missing; R2/ClamAV unconfigured |
| **AI-01** | **NOT FIXED** | FastAPI lacks Pydantic request schemas, body caps, S2S replay cache, and `503` readiness |
| **NEW-01** | **NOT FIXED** | Offer UI doesn't hide `Accept (MFA)` on own counteroffer (DB blocks it) |
| **NEW-02** | **NOT FIXED** | `rate-limit-core.ts` falls back to hardcoded dev salt if env salts are unset in prod |
| **NEW-03** | **NOT FIXED** | Upstash `fetch()` lacks `AbortSignal.timeout(3000)` |
| **NEW-04** | **NOT FIXED** | `registerAction`/`forgotPasswordAction` return generic message when `backend === "unavailable"` |
| **OBS-01** | **NOT FIXED** | `/api/v1/health/ready` returns `200` with all checks `false` |
| **OBS-02** | **NOT FIXED** *(New)* | `force-dynamic` root layout disables CDN caching on public marketing pages |
| **L1–L5** | **NOT FIXED** | Dead `new-listing-form.tsx`, unpinned Python deps/no `HEALTHCHECK`, unwired `logger.ts`, offline `pnpm audit`, `next lint` deprecation |

---

## 8. Step 14 — Final Baseline Verification (Zero Regressions)

| Command | Result | Duration / Notes |
| :--- | :---: | :--- |
| `python -m unittest discover -s apps\ai-service\tests -v` | **PASS (7/7)** | `0.002s` |
| `pnpm run typecheck` | **PASS (0 errors)** | `@bm/shared` + `@bm/web` |
| `pnpm run lint` | **PASS (0 warnings, 0 errors)** | Next 16 `next lint` deprecation notice |
| `pnpm run test` | **PASS (6/6 suites, 40/40 passed)** | `6.89s` |
| `pnpm run build` | **PASS (45/45 dynamic routes)** | Next.js `15.5.31` |

---

## 9. Final Verdict

# **D. PARTIALLY VALIDATED — SOME TESTS PASSED, OTHERS BLOCKED.**

- **Passed:** Real Playwright Chromium `161` CSP/nonce/hydration/security-header suite (13/13 routes, 0 violations, 0 errors), live HTTP CSRF/Auth/Webhook safety probes, and all 47 automated tests + build.
- **Blocked:** Live Staging Supabase RLS, PostgreSQL backup/restore (`pg_dump`/`pg_restore`), R2 + ClamAV EICAR scanning, Upstash Redis live rate limits, Stripe/Razorpay test webhooks, and DB-backed load testing.

*Stopped cleanly awaiting your approval for: (1) PostgreSQL client & Docker Desktop/ClamAV installation, (2) Staging cloud account credentials, and/or (3) fixing the remaining Medium/Low hardening items (`OBS-01`, `NEW-02`–`NEW-04`, `DB-05`, `DB-07`, `DB-08`, `ARCH-02`, `AUTH-01`, `PAY-01`, `DOC-01`, `AI-01`).*
