# Phase 21.1 — Supabase Authentication & MFA Security Report

**Date:** 2026-12-26  
**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Staging Supabase Project:** `hackathon` (`ffqqndqnkrufoczfihyo`, `eu-west-1`, PostgreSQL `17.12.0.012`)  
**Scope:** Full audit, hardening, and TOTP MFA implementation across Next.js App Router + Supabase Auth (`@supabase/ssr`).  
**Constraints honored:** Architecture preserved (Supabase Auth; no Firebase migration). Migrations `0001`–`0006` untouched. No Production access. No secrets exposed. Existing dashboards and routes preserved.

---

## 1. Inspection Summary & Implemented Changes

| Area | Pre-Phase 21 Status | Implemented in Phase 21 |
| --- | --- | --- |
| **Registration** | Zod-validated, rate-limited, non-leaking response | Fixed `rl.backend === "unavailable"` outage message (`NEW-04` resolved for registration). |
| **Login** | Rate-limited, safe errors, open-redirect guard | Extracted shared `sanitizeRedirectPath()` (blocks `//`, `\`, control chars, non-relative URLs). Added post-login `getAuthenticatorAssuranceLevel()` check — accounts with a verified MFA factor redirect automatically to `/mfa-challenge?next=<safePath>`. |
| **Logout** | Server action calling `supabase.auth.signOut()` | Preserved; exposed on `/mfa-challenge` as well so stuck users can switch accounts safely. |
| **Password reset** | Forgot-password rate-limited; reset-password had no rate limit or session revocation | Fixed forgot-password `rl.backend === "unavailable"` message. Added rate limit (`auth:reset-confirm:${ip}`), explicit `supabase.auth.getUser()` verification, and `supabase.auth.signOut({ scope: "others" })` after password update so stolen sessions are revoked. |
| **Email verification** | `/auth/callback` exchanged PKCE `code` with basic redirect check | Switched to shared `sanitizeRedirectPath()`. |
| **Session & Cookies** | `httpOnly`, `sameSite: "lax"`, `secure` in prod; `auth.getUser()` | Added `/mfa-challenge` to `PROTECTED_PREFIXES` and marked `/login`, `/register`, `/forgot-password`, `/reset-password` with `Cache-Control: private, no-store, max-age=0`. |
| **Trusted Roles & Account Status** | `authorization.ts` loaded `public.user_roles` via `auth.getUser()` (good) but did **not** enforce `profiles.status` | Loaded `profiles.status` and `nextAal` in `getAuthenticatedSession()`. Enforced `isActiveAccount(session)` inside `canPerformAdminAction`, `canPerformModeratorAction`, and `canPerformSensitiveFinancialAction` — restricted/suspended/deleted accounts are denied even with `admin` + `aal2`. |
| **TOTP MFA (New)** | UI/actions did **not** exist (users could only view `session.aal`) | Created complete TOTP lifecycle: `packages/shared/src/schemas.ts` (`mfaCodeSchema`, `mfaEnrollSchema`, `mfaFactorIdSchema`), `apps/web/src/modules/auth/mfa-actions.ts` (`getMfaSecurityState`, `enrollTotpMfaAction`, `verifyTotpMfaAction`, `unenrollTotpMfaAction`), `apps/web/src/components/auth/mfa-manager.tsx`, `apps/web/src/components/auth/mfa-challenge-form.tsx`, and `apps/web/src/app/(auth)/mfa-challenge/page.tsx`. Wired into Buyer Settings, Seller Settings, and Admin Settings. |
| **Admin Layout UX** | Dead-end "Admin access denied" box for `aal1` admins/mods | Distinguishes `aal1` admins/mods from unauthorized users and links directly to `/mfa-challenge?next=/admin` (if enrolled) or `/dashboard/seller/settings#mfa` (if not yet enrolled). |

---

## 2. Security Controls Implemented

- **No unsafe HTML for QR codes:** `isValidQrCodeDataUrl()` restricts QR values strictly to `data:image/svg+xml;utf8,`, `data:image/svg+xml;base64,`, or `data:image/png;base64,`, rendered solely inside `<img src={...} />` (zero `dangerouslySetInnerHTML`).
- **Rate-limited MFA endpoints:** Enroll (`5 / 5m`), verify (`5 / 1m`), and unenroll (`5 / 5m`) keyed by HMAC-hashed user ID via `checkRateLimit()`.
- **MFA downgrade / lockout protection:** `canRemoveMfaFactor()` blocks removing any verified factor at `aal1` and prevents `admin` / `moderator` accounts from removing their **last** verified factor (must enroll a backup factor first). Immediately calls `supabase.auth.refreshSession()` after successful unenroll so `aal2 -> aal1` downgrade takes effect without waiting for JWT expiry.
- **Database-backed roles only:** `authorization.ts` reads `public.user_roles` using server-verified `supabase.auth.getUser()` — never `user_metadata` or `getSession()`.
- **Recovery codes honesty:** Supabase Auth's end-user TOTP API does **not** include built-in recovery/backup codes (dashboard recovery codes apply only to Supabase platform accounts). Rather than building custom plaintext/unreviewed recovery-code storage, the UI clearly recommends enrolling a **second backup authenticator app**.
- **Enforcement matrix:**
  - Administrators (`canPerformAdminAction`): Active account + `admin` role + `aal2` (+ PostgreSQL `is_admin_mfa()`).
  - Moderators (`canPerformModeratorAction`): Active account + `admin`/`moderator` role + `aal2` (+ PostgreSQL `is_mod_or_admin_mfa()`).
  - Sensitive financial operations (`canPerformSensitiveFinancialAction`): Active account + `aal2` (+ PostgreSQL `accept_offer_atomic()` / `offers` RLS `aal2` checks).

---

## 3. Files Created / Modified

**Created:**
- [apps/web/src/modules/auth/mfa-actions.ts](../apps/web/src/modules/auth/mfa-actions.ts)
- [apps/web/src/components/auth/mfa-manager.tsx](../apps/web/src/components/auth/mfa-manager.tsx)
- [apps/web/src/components/auth/mfa-challenge-form.tsx](../apps/web/src/components/auth/mfa-challenge-form.tsx)
- [apps/web/src/app/(auth)/mfa-challenge/page.tsx](../apps/web/src/app/(auth)/mfa-challenge/page.tsx)
- [tests/phase21-auth-mfa.test.ts](../tests/phase21-auth-mfa.test.ts) *(11 new tests)*
- [docs/phase-21.1-authentication-mfa-report.md](phase-21.1-authentication-mfa-report.md)

**Modified:**
- [packages/shared/src/schemas.ts](../packages/shared/src/schemas.ts)
- [apps/web/src/modules/auth/policies.ts](../apps/web/src/modules/auth/policies.ts)
- [apps/web/src/modules/auth/authorization.ts](../apps/web/src/modules/auth/authorization.ts)
- [apps/web/src/modules/auth/actions.ts](../apps/web/src/modules/auth/actions.ts)
- [apps/web/src/lib/supabase/middleware.ts](../apps/web/src/lib/supabase/middleware.ts)
- [apps/web/src/app/auth/callback/route.ts](../apps/web/src/app/auth/callback/route.ts)
- [apps/web/src/app/admin/layout.tsx](../apps/web/src/app/admin/layout.tsx)
- [apps/web/src/app/dashboard/buyer/settings/page.tsx](../apps/web/src/app/dashboard/buyer/settings/page.tsx)
- [apps/web/src/app/dashboard/seller/settings/page.tsx](../apps/web/src/app/dashboard/seller/settings/page.tsx)
- [apps/web/src/app/admin/settings/page.tsx](../apps/web/src/app/admin/settings/page.tsx)

---

## 4. Test & Build Results

| Check | Command | Result |
| --- | --- | --- |
| Python AI tests | `python -m unittest discover -s apps\ai-service\tests -v` | **PASS — 7/7** (`0.001s`) |
| TypeScript typecheck | `pnpm run typecheck` | **PASS — 0 errors** (`@bm/shared` + `@bm/web`) |
| ESLint | `pnpm run lint` | **PASS — 0 warnings, 0 errors** *(Next 16 deprecation notice)* |
| Vitest suite (incl. 11 new Phase 21 tests) | `pnpm run test` | **PASS — 8/8 files, 57/57 tests** (`2.48s`) |
| Next.js production build | `pnpm run build` | **PASS — 46/46 dynamic routes** (incl. new `/mfa-challenge` route, `Next.js 15.5.31`) |

### What Phase 21 Tests Cover
- Open-redirect payloads (`//evil.com`, `/\evil.com`, `https://`, `javascript:`, CRLF injection).
- QR code data URL allowlist (rejects `javascript:`, remote URLs, raw `<svg>`).
- 6-digit TOTP code, friendly name, and factor UUID validation.
- `AAL1` vs `AAL2` denial/allow across Admin, Moderator, and sensitive financial ops.
- Suspended/restricted/deleted account denial even with `admin` + `AAL2`.
- Privilege escalation checks (mod cannot run admin actions; buyer cannot run mod actions).
- MFA challenge routing (`requiresMfaChallenge`) and factor removal rules (`AAL2` required, admin/mod cannot remove last verified factor).
- Source-level invariants: `user_roles` only (never `user_metadata` or `getSession()`), `/mfa-challenge` & auth `no-store`, `signOut({ scope: "others" })` on password reset, no `dangerouslySetInnerHTML`, `refreshSession()` on unenroll.

---

## 5. Manual Supabase Dashboard Configuration Required

Perform these steps inside **Supabase Dashboard → `hackathon` (`ffqqndqnkrufoczfihyo`)** *(never paste secrets in chat)*:

1. **Authentication → URL Configuration**
   - Set **Site URL**: `http://localhost:3000` (replace with staging/production HTTPS URL when deployed).
   - Add **Redirect URLs**: `http://localhost:3000/auth/callback` (and staging/production `/auth/callback`).
2. **Authentication → Sign In / Providers → Email**
   - Enable **Confirm email** (ON).
   - Set **Minimum password length**: `10` (matches `registerSchema`).
   - Enable **Secure password change** (requires recent auth) if available on your plan.
3. **Authentication → Multi-Factor**
   - Confirm **TOTP (App Authenticator)** enrollment and verification are **Enabled**.
   - Keep **Phone MFA** disabled unless an SMS provider is intentionally configured.
4. **Authentication → Sessions / JWT**
   - Set **JWT expiry** to `3600` seconds (1 hour) or shorter for production.
   - Review **Refresh token rotation** (enabled with reuse detection).
5. **Authentication → Rate Limits**
   - Configure email/OTP/token verification rate limits and SMTP (Resend) before staging email tests.
6. **Authentication → Attack Protection**
   - Enable **CAPTCHA** (Cloudflare Turnstile or hCaptcha) before public launch.
   - Enable **Leaked password protection** (HaveIBeenPwned check) when available on Supabase Pro.
7. **Local server-only env (`apps/web/.env.local`)**
   - Add `SUPABASE_SERVICE_ROLE_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and `RATE_LIMIT_SALT` directly (never commit or share).

---

## 6. Remaining Vulnerabilities & Limitations

1. **Live HTTP Auth/MFA E2E tests not yet executed (`BLOCKED`):** Full browser testing of real signup → email verification → login → QR enrollment → invalid TOTP rejection → `AAL2` elevation → admin access → factor removal requires configuring Redirect URLs, SMTP/Resend, `UPSTASH_REDIS_*`, and `SUPABASE_SERVICE_ROLE_KEY`. **No live Auth/MFA results fabricated.**
2. **No native end-user recovery codes:** Supabase Auth does not supply end-user TOTP recovery codes; users who lose all enrolled devices require an out-of-band admin/support reset procedure.
3. **Rate-limit fallback salt (`NEW-02`):** Still documented in `src/lib/rate-limit-core.ts` — configure `RATE_LIMIT_SALT` explicitly in staging/production.
4. **Account deletion / JWT revocation:** Deleting a user does not immediately invalidate existing JWTs until expiry (keep JWT expiry ≤ 1 hour; consider checking `auth.sessions` on ultra-sensitive ops before launch).
5. **Upstash Redis unconfigured locally:** Production mode fails closed cleanly on auth/MFA rate-limited actions when Redis is missing.

---

## 7. Staging Validation Status & Production Readiness Verdict

- **Staging Auth/MFA Implementation Status:** **`IMPLEMENTED & UNIT-TESTED (57/57 PASS) — LIVE HTTP E2E PENDING DASHBOARD/ENV SETUP`**
- **Production Readiness Verdict:** **`NOT YET PRODUCTION READY`** — requires:
  1. Manual Supabase Auth dashboard settings above (Redirect URLs, SMTP/Resend, MFA enabled, Turnstile/CAPTCHAs, leaked-password check),
  2. Live browser E2E tests of TOTP enroll/challenge/verify/unenroll + invalid code + `AAL1`/`AAL2` gates on `hackathon`,
  3. Upstash Redis staging configuration + `RATE_LIMIT_SALT`, and
  4. Separate Supabase **Pro** Production project with PITR and explicit launch approval.
