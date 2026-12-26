# Security Architecture

## 1. Security Philosophy: Defense in Depth

Security is built into every layer so that a single bug never exposes another user's data, documents, or money:

1. **Edge (Cloudflare):** WAF, DDoS protection, TLS 1.3, Bot Management, coarse IP rate limits.
2. **Application (Next.js BFF):** Auth verification, RBAC + ownership checks, Zod validation, CSRF protection, Upstash Redis rate limiting, security headers.
3. **Internal Services (FastAPI & ClamAV on Google Cloud Run):** Private ingress / IAM / S2S signed authentication, Pydantic validation, self-hosted ClamAV malware scanning, prompt-injection defense, PII redaction, token caps.
4. **Database (Supabase Pro PostgreSQL + PITR):** Row Level Security (RLS) on every user table, least-privilege roles, encrypted secrets references, append-only audit logs.
5. **Storage (Cloudflare R2):** Separate public/private buckets, quarantine-until-scanned uploads, short-lived presigned URLs.

---

## 2. Authentication & Session Security

- **Identity Provider:** Supabase Auth (handles salted password hashing, OAuth state/PKCE, email verification, and password reset tokens).
- **Session Storage:** `HttpOnly`, `Secure`, `SameSite=Lax` cookies via `@supabase/ssr` — **never** store JWTs in `localStorage` or `sessionStorage` (prevents theft via XSS).
- **Token Lifecycle:** Short-lived access tokens (e.g., 15–60 min) + rotating refresh tokens with reuse detection.
- **MFA (TOTP):**
  - **Mandatory** for `admin` (and `moderator` / `auditor`) accounts.
  - **Recommended** for sellers on login/onboarding.
  - **Mandatory (`AAL2`) for sensitive financial operations**, including connecting/disconnecting revenue providers, submitting/countering/accepting offers, and approving high-sensitivity financial data room actions.
- **Step-Up Re-Authentication:** Require recent password/MFA verification before sensitive actions (changing email, connecting/disconnecting revenue providers, submitting or accepting an offer, revoking admin roles).
- **Brute-Force Protection:** Upstash Redis rate limits + exponential backoff + Cloudflare bot checks on auth endpoints.

---

## 3. Authorization, RBAC & Tenant Isolation

- **Deny by Default:** Every endpoint and database table denies access unless an explicit rule grants it.
- **Multi-Layer Enforcement:**
  1. Next.js BFF checks session + role (`user_roles` table) + resource ownership / NDA status.
  2. PostgreSQL **RLS policies** enforce the exact same isolation using `auth.uid()` so even an accidental missing `WHERE` clause cannot leak another user's rows.
- **No Client-Trusted Roles:** Roles are never read from request bodies or editable `user_metadata`; they live in `user_roles`, writable only by restricted server-side admin operations.
- **Confidential Listing Split:** Public listing fields live in `listings`; secret domains/names live in `listing_private_details` so public queries can never accidentally return confidential data.
- **Future Org Tenancy:** `organization_id` is reserved on `listings` so multi-user buyer firms/funds can be added cleanly later with org-scoped RLS policies.

---

## 4. Secrets Management & API Key Protection

- **Zero Secrets in Code or Git:** Never commit `.env`, keys, tokens, or connection strings. Only commit `.env.example` containing empty placeholder variable names.
- **Strict Environment Separation:**
  - `NEXT_PUBLIC_*` variables are assumed **100% public** — only safe values (e.g., Supabase URL, Supabase anon key, public app URL) may ever use this prefix.
  - Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `INTERNAL_S2S_SIGNING_KEY`, `R2_SECRET_ACCESS_KEY`, `UPSTASH_REDIS_REST_TOKEN`, `RESEND_API_KEY`) live strictly in Vercel / Google Cloud Run secret managers and never reach client bundles (enforced via `server-only` imports in Next.js).
- **Third-Party Revenue Provider Keys:**
  - Always request **read-only**, minimum-scope permissions (e.g., Stripe restricted read-only key or OAuth; same least-privilege principle if Razorpay is adopted after evaluation).
  - Encrypt provider tokens at rest using **envelope encryption** (or Supabase Vault / KMS-managed key) and store only `secret_ref` in `revenue_connections`.
  - Never echo provider keys back to the browser after saving; mask them immediately and provide a **Revoke / Disconnect** button.
- **GitHub Safeguards:** Enable secret scanning + push protection, branch protection on `main`, and scheduled key rotation procedures.

---

## 5. Secure Document Storage (Cloudflare R2)

Data room files (P&Ls, tax returns, bank statements, contracts) are high-value targets.

| Control | Implementation |
| :--- | :--- |
| **Bucket Separation** | Public bucket (`marketplace-public-media`) for sanitized thumbnails only; private bucket (`marketplace-private-dataroom`) with **zero public access**. |
| **Unguessable Keys** | Use UUID object keys (`quarantine/{listing_id}/{doc_uuid}` → `listings/{listing_id}/{doc_uuid}`). Never use user-supplied filenames in paths (blocks path traversal). |
| **Allowlist & Size Caps** | Allow only explicit safe MIME types (e.g., `application/pdf`, `image/png`, `image/jpeg`, `text/csv`, `.xlsx`). Block `.html`, `.svg`, `.js`, `.exe`, `.zip` macros unless explicitly handled safely. Enforce per-file (e.g., 25 MB) and per-listing quotas. |
| **Magic-Byte Verification** | After upload, verify the real file header matches the declared MIME type and actual byte size matches the DB record. |
| **Quarantine & Self-Hosted ClamAV Scan** | All uploads land in a quarantine prefix with `scan_status = 'quarantined'`. A private **self-hosted ClamAV** worker scans every file with automatically updated virus signatures before moving status to `clean`. Buyers can **never** download until `clean`. Infected files are isolated and purged. |
| **Short-Lived Presigned URLs** | Uploads: PUT URL expires in 5 minutes. Downloads: GET URL expires in 60–120 seconds with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`. |
| **Access + Audit Gate** | Every download URL generation verifies auth + ownership (or approved access request + signed NDA + matching `access_level`) and records `document.downloaded` in `audit_logs`. |

---

## 6. OWASP Top 10 Mitigations

| Vulnerability | Planned Mitigation |
| :--- | :--- |
| **SQL Injection** | Parameterized queries via Supabase client / prepared statements only. Zero raw string concatenation in SQL. Strict Zod/Pydantic validation on filter/sort fields (allowlist sort columns). |
| **Cross-Site Scripting (XSS)** | React auto-escaping; **avoid** `dangerouslySetInnerHTML`. Store messages/descriptions as plain text or safe Markdown rendered with strict sanitization (e.g., disallow raw HTML/script/`javascript:` URLs). Enforce strict `Content-Security-Policy` (CSP) header. |
| **Cross-Site Request Forgery (CSRF)** | `SameSite=Lax` cookies, explicit `Origin` / `Referer` header verification on all state-changing routes, and no state changes via `GET` requests. |
| **Broken Object Level Auth (IDOR)** | UUID PKs (non-enumerable) + BFF ownership checks + PostgreSQL RLS policies on every table. Automated negative tests asserting User A cannot read/write User B's resources. |
| **SSRF (Server-Side Request Forgery)** | FastAPI revenue connectors talk only to hardcoded allowlisted provider domains (e.g., `api.stripe.com`, and `api.razorpay.com` only if adopted), never arbitrary user-supplied URLs. Disable automatic redirects or re-validate targets if URL previews are ever added. |
| **Mass Assignment** | Explicit Zod/Pydantic input schemas picking only allowed fields; never spread raw request JSON into database `insert`/`update` calls. |
| **Clickjacking & MIME Sniffing** | Security headers: `X-Frame-Options: DENY` (or `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS. |
| **Vulnerable Dependencies** | GitHub Dependabot alerts, automated lockfile checks, `npm audit` / `pip-audit`, CodeQL / Semgrep SAST in CI. |

---

## 7. AI-Specific Security (OpenAI + FastAPI)

1. **Prompt Injection Defense:** User-supplied listing descriptions and uploaded PDFs are treated as **untrusted data**, wrapped in clear structural delimiters. System instructions forbid the model from executing instructions found inside documents or returning arbitrary HTML/URLs.
2. **Structured Outputs Only:** Use OpenAI JSON Schema structured outputs validated again by Pydantic before storing or rendering.
3. **No Autonomous Authority & Never Verified Financial Data:** AI outputs are **strictly estimates** — they must **never** be treated as verified financial information, overwrite `revenue_snapshots`, change `verification_tier`, approve listings, grant access, or override deterministic valuation guardrails (min/max sanity clamps).
4. **PII Redaction Before AI Calls:** Strip emails, phone numbers, tax IDs, bank account numbers, and customer names before sending text to OpenAI.
5. **No Training on Customer Data:** Use OpenAI API enterprise/standard data privacy settings (zero retention / non-training policy as supported by the chosen plan) and minimize payload size.
6. **Cost & Abuse Caps:** Per-user/per-listing Redis rate limits, max input token limits, max output token limits, and monthly OpenAI spend hard caps + alerts.

---

## 8. API Security & Rate Limiting

- **Distributed Rate Limiting:** Upstash Redis sliding-window counters keyed by IP (public routes), user ID (authenticated routes), and listing ID (expensive AI routes).
- **Idempotency & Replay Protection:** `Idempotency-Key` support for critical mutations; webhook HMAC signature validation + timestamp window + `webhook_events` deduplication table.
- **Request Size Limits:** Enforce JSON payload size limits (e.g., 100 KB for normal API routes) so attackers cannot exhaust server memory.
- **Safe Error Handling:** Never expose stack traces, SQL queries, internal hostnames, or SDK secrets in API responses. Log full diagnostic context server-side with `X-Request-Id`.

---

## 9. Audit Logging & Sensitive Operations

The following events **always** emit an append-only row in `audit_logs`:
- Authentication & security: MFA enabled/disabled, password/email changed, suspicious login blocks, failed S2S auth attempts.
- Roles & admin: role granted/revoked, user restricted/suspended, listing approved/rejected/frozen.
- Revenue & verification: provider connected/disconnected, verification tier changed, anomaly flag raised.
- Confidentiality & data room: NDA accepted, access request approved/revoked, private listing details viewed, data room document uploaded/deleted/download URL issued.
- Deal lifecycle: offer submitted/countered/accepted/declined, deal stage updated.

**Privacy rule:** Scrub passwords, API keys, tokens, full IPs (store salted hash), and raw financial document bodies from `audit_logs.metadata`.

---

## 10. Logging, Privacy & Compliance Readiness

- **Global Privacy Baseline (GDPR / CCPA-ready):** Support user data export, account deletion/anonymization requests (while keeping immutable anonymized deal/audit records where legally required), minimal cookie banner if analytics are added, and clear Privacy Policy / Terms / NDA templates reviewed by legal counsel once target legal jurisdiction is confirmed.
- **No Financial Custody / Escrow:** The platform does not implement escrow or hold buyer/seller acquisition funds, avoiding payment-custody risk and regulatory exposure.
- **Transactional Email Security (Resend):** Authenticate sender domain with SPF, DKIM, and DMARC once the production domain is chosen; never include confidential document attachments or secret links in plaintext emails.
- **Structured Server Logging:** JSON logs with `request_id`, `actor_id` (UUID), route, status, latency — never log `Authorization` headers, cookies, or request bodies containing secrets.
