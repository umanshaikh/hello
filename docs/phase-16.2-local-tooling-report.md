# Phase 16.2 — Local Staging Tooling Preparation Report

**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Date:** 2026-12-24  
**Mode:** Local Tooling Preparation Only — **zero application code modified, zero migrations applied, zero external accounts connected, zero Docker/WSL2 or global `PATH` changes made.**

---

## 1. Tools Installed & Verified

| Tool | Version | Installation Method | Verification Result |
| :--- | :--- | :--- | :--- |
| **Supabase CLI** | `3.8.0` | Root devDependency (`pnpm add -D -w supabase`) — zero global `PATH` changes | `pnpm exec supabase --version` → `3.8.0`; `--help` works cleanly. *(Not logged in; no project linked.)* |
| **Playwright (`@playwright/test`)** | `1.66.1` | Root devDependency (`pnpm add -D -w @playwright/test`) | `pnpm exec playwright --version` → `Version 1.66.1`. |
| **Playwright Chromium** | `161.0.8219.4` (v1260) | `pnpm exec playwright install chromium` (user cache `%LOCALAPPDATA%\ms-playwright`) | Headless launch smoke test (`scratch/pw-smoke.mjs`) passed: `{"ok":true,"title":"Playwright Smoke OK","chromiumVersion":"161.0.8219.4"}`. |

---

## 2. Existing Environment Preserved

| Tool | Version | Status |
| :--- | :--- | :---: |
| **Node.js** | `v22.14.0` | Preserved & verified |
| **pnpm** | `10.0.0` | Preserved & verified |
| **Python** | `3.13.14` | Preserved & verified |
| **Chrome / Edge** | Pre-installed in Program Files | Preserved |
| **Existing apps (`apps/web`, `packages/shared`, `apps/ai-service`)** | Unmodified | Preserved (no app code or existing tests changed) |

---

## 3. Tools Still Missing & Safe Preparation Options

| Tool | Status | Reason Not Installed Automatically | Recommended Next Step (With Approval) |
| :--- | :---: | :--- | :--- |
| **`psql` & `pg_dump`** (PostgreSQL client) | **MISSING** | No existing `C:\Program Files\PostgreSQL` install found; global installers modify system `PATH` / Windows services and require approval. | Approve installing official PostgreSQL client binaries (`winget install PostgreSQL.PostgreSQL`) or extract portable `bin/` binaries into a user folder without registering a DB service. |
| **Docker Desktop / WSL2** | **MISSING** | Explicitly not approved in Phase 16.2; modifies Windows virtualization/WSL2 and requires reboot. | Approve separately if local Supabase stack or Linux ClamAV container is desired. |
| **ClamAV (`clamscan` / `clamd`)** | **MISSING** | No existing `C:\Program Files\ClamAV` found; safest Windows approach matches Cloud Run Linux runtime via Docker `clamav/clamav`. **Not claimed operational.** | Run `clamav/clamav` container after Docker approval (or explicitly approve official ClamAV Windows zip + `freshclam` setup). No real malware will ever be used — EICAR test file only. |
| **Google Cloud CLI (`gcloud`)** | **MISSING** | Not needed until deploying `apps/ai-service` to Cloud Run. | Defer until deployment sprint. |

---

## 4. Documentation & Template Updates

- **`.env.example`:** Added empty placeholder `RATE_LIMIT_SALT=` under the Upstash Redis section (zero secret values generated or added).
- **`OBS-01` (`/api/v1/health/ready`):** Intentionally **not modified** in Phase 16.2. Remains documented in `docs/phase-16.1-staging-infrastructure-plan.md` for a future approved remediation sprint.

---

## 5. Installation Notes / Warnings

- Supabase CLI prints a harmless sandbox notice: `Warning: could not save telemetry state in C:\Users\Lenovo\.supabase; set SUPABASE_TELEMETRY_DISABLED=1 to opt out`.
- `pnpm` prints an expected sandbox notice reading `C:\Users\Lenovo\.npmrc` (`EPERM`).
- Zero installation errors occurred for Supabase CLI, `@playwright/test`, or Chromium (`+5` packages, `316.7 MiB` Chromium + `138.9 MiB` headless shell + FFmpeg + Winldd).

---

## 6. Full Regression Verification Results

| Check | Result | Notes |
| :--- | :---: | :--- |
| Playwright Chromium local launch (`scratch/pw-smoke.mjs`) | **PASS** | Chromium `161.0.8219.4` launched & read DOM title cleanly |
| `python -m unittest discover -s apps\ai-service\tests -v` | **PASS (7/7)** | `0.002s` |
| `pnpm run typecheck` | **PASS (0 errors)** | `@bm/shared` + `@bm/web` |
| `pnpm run lint` | **PASS (0 warnings, 0 errors)** | Next 16 `next lint` deprecation notice |
| `pnpm run test` | **PASS (6/6 suites, 40/40 passed)** | `2.01s` |
| `pnpm run build` | **PASS (45/45 dynamic routes)** | Next.js `15.5.31` |

---

## 7. Remaining Blockers Before Staging Security Validation

1. Provisioning isolated Staging cloud services (Supabase `bm-staging`, Upstash Redis + `RATE_LIMIT_SALT`, Cloudflare R2 `bm-staging-private`/`bm-staging-public`, optional Stripe/Razorpay Test Mode & Resend).
2. Approving `psql`/`pg_dump` installation (for backup/restore verification in 16H).
3. Approving Docker Desktop / WSL2 (for ClamAV EICAR test in 16D) or selecting an alternative Linux staging runner.
4. Approving follow-up fixes for `OBS-01`, `NEW-02`–`NEW-04`, and Medium findings before Production.

---

*Phase 16.2 complete. Zero external accounts connected, zero migrations applied, zero deployments run. Waiting for your approval.*
