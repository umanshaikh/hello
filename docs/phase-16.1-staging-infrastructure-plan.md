# Phase 16.1 — Isolated Staging Infrastructure Plan

**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Date:** 2026-12-24  
**Mode:** Infrastructure Planning Only — **zero application code modified, zero migrations applied, zero deployments run, zero credentials invented or requested.**

---

## 1. Minimum Practical Staging Infrastructure Checklist

Designed for a **student / solo-builder budget** while keeping Staging strictly isolated from Production (pricing and free-tier quotas vary over time — verify current terms on each provider's site before creating accounts).

| Service | Staging Role | Minimum Practical Option | Typical Tier / Cost Note | Required for Phase 16? |
| :--- | :--- | :--- | :--- | :---: |
| **Supabase (Staging)** | PostgreSQL + Auth + RLS + MFA | Dedicated `bm-staging` project | Free tier available for small testing *(no PITR on Free; Pro + PITR reserved for Production)* | **Yes (Mandatory)** |
| **Upstash Redis (Staging)** | Distributed rate limiting & cache | Dedicated `bm-staging-redis` DB | Serverless HTTP free tier generally covers testing volume | **Yes (Mandatory)** |
| **Cloudflare R2 (Staging)** | Private data-room & public media buckets | Two separate staging buckets (`bm-staging-private`, `bm-staging-public`) | Zero egress fees; free tier generally covers small test PDFs | **Yes (for 16D)** |
| **Resend (Staging)** | Auth/notification emails | Separate staging API key + sandbox sender / verified test domain | Low-volume free tier typically available | Recommended |
| **Stripe (Test Mode)** | Revenue verification & webhook testing | Built-in **Test Mode** key + Stripe CLI webhook forwarding | Free (no real charges) | Recommended (16G) |
| **Razorpay (Test Mode)** | India INR revenue & webhook evaluation | Built-in **Test Mode** key + test webhook secret | Free (no real charges) | Optional / India eval (16G) |
| **OpenAI API** | Optional valuation prose enrichment | Separate low-cap staging project/key (e.g., `$5` hard limit) | Pay-as-you-go *(FastAPI runs deterministically without it)* | Optional |
| **S2S HMAC Signing Key** | Next.js ↔ FastAPI internal auth | Randomly generated 32+ byte secret (`openssl rand -hex 32`) | Free (self-generated, unique per env) | **Yes (when AI service runs)** |
| **Python / FastAPI (Staging)** | AI & specialized service | Local `python -m venv` during early testing, or private Cloud Run `bm-ai-staging` | Free locally; Cloud Run pay-per-request / free tier limits | Recommended |
| **ClamAV Malware Scanner** | Scan quarantined uploads (EICAR test) | Local Docker container (`clamav/clamav`) during 16D, or private sidecar on Cloud Run | Free open-source *(needs ~2–3 GB RAM for virus DB)* | **Yes (for 16D)** |
| **Chromium + Playwright** | Browser CSP hydration & CSRF tests | `pnpm` / `npx playwright` driving Chromium (or existing Chrome/Edge binary) | Free open-source | **Yes (for 16E)** |
| **Backup & Recovery** | Staging snapshot & restore test | Manual `pg_dump` export (or Supabase dashboard backup on Pro) | Free with `pg_dump`; PITR planned on Prod Supabase Pro | **Yes (for 16H)** |

> **Golden Rule:** Never reuse any Staging API key, webhook secret, `RATE_LIMIT_SALT`, `INTERNAL_S2S_SIGNING_KEY`, R2 bucket, or Redis DB in Production.

---

## 2. Supabase Project Separation Procedure

1. Create a **brand-new Supabase organization/project** named e.g. `bm-staging` (do **not** reuse any project holding real user data).
2. Record only the non-secret **Project Reference ID** (e.g., `abcdefghijklmnop` from `https://<ref>.supabase.co`) in your private team runbook, explicitly labeled `STAGING`.
3. Once a Production project (`bm-prod`) exists later, verify side-by-side that:
   - `STAGING_PROJECT_REF !== PROD_PROJECT_REF`
   - Different database passwords, different anon keys, and different `service_role` keys.
   - Staging email auth uses a safe test inbox (or Mailpit/Inbucket locally) — never real customer lists.
4. **Before running any migrations (future approved phase):**
   - Enable manual/scheduled backup or take a clean schema dump.
   - Confirm `supabase status` / linked project ref matches **Staging** exclusively.
   - Only then apply migrations `0001` → `0005` in order.

*(Zero migrations were applied during Phase 16.1.)*

---

## 3. Environment Variable Design (Inspected from `.env.example`)

All values below must live in `apps/web/.env.local` (gitignored) or platform secret managers — **never committed to Git and never pasted into chat.**

| Variable Name | Purpose | Required? | Where to Obtain | Exposure |
| :--- | :--- | :---: | :--- | :---: |
| `NEXT_PUBLIC_APP_URL` | Base origin for OAuth/email callbacks | **Required** | Local `http://localhost:3000` or Staging URL | Public |
| `NEXT_PUBLIC_APP_NAME` | UI display working name | Optional | Set to `BUSINESS-MARKETPLACE` | Public |
| `NEXT_PUBLIC_SUPABASE_URL` | Staging Supabase API URL | **Required** | Supabase Staging → Project Settings → API | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser-safe anon key (RLS enforced) | **Required** | Supabase Staging → Project Settings → API | Public |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged server-only DB access | **Required (server jobs/webhooks)** | Supabase Staging → Project Settings → API | **Server-Only** |
| `UPSTASH_REDIS_REST_URL` | Distributed rate-limit & cache endpoint | **Required (Prod/Staging)** | Upstash Console → Staging DB → REST API | **Server-Only** |
| `UPSTASH_REDIS_REST_TOKEN` | Auth token for Upstash REST API | **Required (Prod/Staging)** | Upstash Console → Staging DB → REST API | **Server-Only** |
| `RATE_LIMIT_SALT` *(missing from `.env.example`)* | HMAC salt for hashing IP/email rate-limit keys (`NEW-02`) | **Required (Prod/Staging)** | Generate locally: random 32-byte hex | **Server-Only** |
| `AI_SERVICE_BASE_URL` | Private URL of FastAPI service | Required for AI | Local `http://127.0.0.1:8000` or private Cloud Run URL | **Server-Only** |
| `INTERNAL_S2S_SIGNING_KEY` | Shared HMAC-SHA256 key (`web` ↔ `ai-service`) | Required for AI | Generate locally: random 32-byte hex | **Server-Only** |
| `OPENAI_API_KEY` | Optional LLM explanation enrichment | Optional | OpenAI Platform (low budget hard cap) | **Server-Only** |
| `R2_ACCOUNT_ID` | Cloudflare account identifier | Required for 16D | Cloudflare Dashboard → R2 | **Server-Only** |
| `R2_ACCESS_KEY_ID` | Scoped R2 token access key (staging buckets only) | Required for 16D | Cloudflare R2 → Manage API Tokens | **Server-Only** |
| `R2_SECRET_ACCESS_KEY` | Scoped R2 token secret key | Required for 16D | Cloudflare R2 → Manage API Tokens | **Server-Only** |
| `R2_PUBLIC_BUCKET` | Public sanitized listing media bucket | Required for media | Staging bucket name (e.g., `bm-staging-public`) | **Server-Only** |
| `R2_PRIVATE_BUCKET` | Private quarantine & data-room bucket | Required for 16D | Staging bucket name (e.g., `bm-staging-private`) | **Server-Only** |
| `RESEND_API_KEY` | Transactional email API key | Recommended | Resend Dashboard → API Keys (Staging) | **Server-Only** |
| `EMAIL_FROM_ADDRESS` | Verified sender address | Recommended | Resend verified domain / sandbox | **Server-Only** |
| `STRIPE_SECRET_KEY` | Stripe **test-mode** restricted read-only key | Recommended (16G) | Stripe Dashboard (Test Mode toggle ON) | **Server-Only** |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret (`whsec_...`) | Recommended (16G) | Stripe Test Webhooks or `stripe listen` | **Server-Only** |
| `RAZORPAY_KEY_ID` | Razorpay **test-mode** key ID (commented in `.env.example`) | Optional (India) | Razorpay Dashboard (Test Mode) | **Server-Only** |
| `RAZORPAY_KEY_SECRET` | Razorpay **test-mode** key secret | Optional (India) | Razorpay Dashboard (Test Mode) | **Server-Only** |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay test webhook signing secret | Optional (India) | Razorpay Test Webhooks | **Server-Only** |

> **Template Gap Found:** `RATE_LIMIT_SALT` is read by `apps/web/src/lib/rate-limit-core.ts` but is **not yet listed in `.env.example`**. Add it in the next approved remediation pass alongside `NEW-02`.

---

## 4. Local Windows Tooling Audit & Safe Setup Plan

### Current Machine Status (Inspected)

| Tool | Current Status | Effect of Installing / Notes |
| :--- | :---: | :--- |
| `node` | **FOUND** (`C:\Users\Lenovo\AppData\Local\Programs\nodejs\node.exe`) | Already ready (`v22.14.0`). |
| `pnpm` | **FOUND** (`C:\Users\Lenovo\AppData\Local\Programs\nodejs\pnpm.ps1`) | Already ready (`10.0.0`). |
| `python` | **FOUND** (`C:\Users\Lenovo\AppData\Local\Programs\Python\Python313\python.exe`) | Already ready (`3.13.14`). |
| `winget` | **FOUND** (`...\WindowsApps\winget.exe`) | Can install user-approved packages cleanly. |
| Chrome / Edge | **FOUND** (standard Program Files paths) | Desktop browser binaries present for manual or Playwright testing. |
| `supabase` CLI | **MISSING** | Needed for linking Staging & `supabase db push` / local stack. Install via `npx supabase` (zero global changes) or Scoop/WinGet. |
| `psql` (PostgreSQL Client) | **MISSING** | Needed for direct read-only SQL checks & `pg_dump` backups. Modifies user/system `PATH` when installed globally. |
| `docker` (Docker Desktop) | **MISSING** | Enables local Supabase stack + self-hosted ClamAV container (`clamav/clamav`). **Requires WSL2 / virtualization changes & reboot — do NOT install silently.** |
| `playwright` | **MISSING** | Needed for automated Chromium CSP hydration & auth tests. Can be installed as a devDependency or run via `npx playwright` after approval. |
| `clamscan` / `clamd` | **MISSING** | Recommended to run via Docker container (`clamav/clamav`) rather than native Windows service to match Cloud Run Linux container behavior. |
| `gcloud` (Google Cloud CLI) | **MISSING** | **Not needed yet** — only required when deploying `apps/ai-service` to Google Cloud Run later. |

*No system-wide installations or PATH/WSL2 modifications were performed during Phase 16.1.*

### Recommended Safe Install Commands (Run Only With Your Approval)
- **Supabase CLI (no global install):** `npx supabase --version` (or global later)
- **PostgreSQL Client (`psql` / `pg_dump`):** `winget install PostgreSQL.PostgreSQL` *(or portable binaries without running a local DB server)*
- **Docker Desktop (for ClamAV + local Postgres tests):** `winget install Docker.DockerDesktop` *(requires WSL2 + restart)*
- **Playwright (automated Chromium CSP test):** Add `@playwright/test` to `devDependencies` + `npx playwright install chromium` in the next approved test sprint.
- **FastAPI virtual env (isolated, zero system impact):** `python -m venv apps\ai-service\.venv`

---

## 5. Investigation of OBS-01 (`/api/v1/health/ready`)

**Inspected File:** `apps/web/src/app/api/v1/health/ready/route.ts` (lines 1–20)

- **Why it returns HTTP `200` despite all 6 checks being `false`:**
  - The route unconditionally returns `NextResponse.json({ status: "ready", checks: { ... } })` with the default HTTP status **`200`**.
  - It checks **environment variable presence only** (no actual TCP/HTTP ping to Supabase or Upstash Redis).
  - *Note:* `apps/ai-service/app/main.py` `/health/ready` exhibits the same behavior (returns HTTP `200` even when `s2s_configured` is `False`).
- **Liveness vs. Readiness:**
  - **Liveness (`/health/live`):** Should **only** confirm the process/event loop is alive (no external dependency checks). Keep returning HTTP **`200`** so orchestrators don't enter restart loops during a temporary DB outage.
  - **Readiness (`/health/ready`):** Should confirm the instance can **safely serve real traffic** — returning HTTP **`503 Service Unavailable`** with `status: "degraded"` / `"not_ready"` when **mandatory** dependencies fail so load balancers stop routing traffic to a broken instance.
- **Recommended Mandatory vs. Optional Checks:**
  - **Mandatory (must fail readiness with `503`):**
    1. Supabase configured + lightweight connectivity check (in Staging/Production).
    2. Upstash Redis configured + ping (because rate limiting fails closed in production!).
    3. `RATE_LIMIT_SALT` present (once `NEW-02` is fixed).
  - **Optional (report boolean in body, do NOT fail readiness to `503`):**
    - `r2Configured` (only needed for data-room endpoints).
    - `stripeWebhookConfigured`, `razorpayWebhookConfigured` (optional during Free Beta).
    - `aiServiceConfigured` (marketplace browsing continues without AI service).
    - `resendConfigured`.
- **Action Status:** Documented only — **no code modified**. Queue for next approved hardening sprint.

---

## 6. Security Precautions & Remaining Blockers

### Security Precautions for Staging Setup
1. Turn **ON** 2FA/MFA on GitHub, Supabase, Cloudflare, Upstash, Stripe, and Razorpay accounts.
2. Create **dedicated Staging tokens** with minimum read-only / staging-bucket-only scopes.
3. Configure **hard spend caps** (`$0` / free tier where available; small `$5` cap if enabling OpenAI).
4. Use **synthetic data only** (`test-buyer@example.com`, fake sample businesses, EICAR test file — never real malware or customer PII).
5. Enable Cloudflare R2 **default-deny private access** on `bm-staging-private` (never attach a public custom domain to it).
6. Never paste secrets into chat, screenshots, issues, or Git commits.

### Remaining Blockers Before Re-Running Phase 16 Live Validation
1. Provisioning the separate **Staging Supabase project** (`bm-staging`) and recording its non-secret project ref.
2. Provisioning **Upstash Redis Staging DB** + generating `RATE_LIMIT_SALT`.
3. Provisioning **Cloudflare R2 Staging buckets** (`bm-staging-private`, `bm-staging-public`) + scoped token.
4. Deciding whether to install **Docker Desktop** (for ClamAV EICAR test) and **Playwright** (for interactive Chromium CSP hydration test).
5. Optionally provisioning **Stripe Test Mode**, **Razorpay Test Mode**, **Resend**, and **OpenAI** test keys.
6. Approving follow-up fixes for `NEW-02` (`RATE_LIMIT_SALT` + `.env.example`), `NEW-03` (fetch timeout), `NEW-04` (outage copy), `OBS-01` (`503` readiness), and Medium findings before Production.

---

*Phase 16.1 planning complete. Zero code modified, zero migrations applied, zero deployments run. Waiting for your approval to proceed.*
