# Development Roadmap

This roadmap breaks implementation into small, safe, reviewable phases so the project stays beginner-friendly, testable, and maintainable. **Do not begin Phase 1 until you approve moving from documentation to implementation.**

---

## 1. Phased Delivery Plan

### Phase 0 — Architecture & Setup Decisions *(Completed)*
- Core documentation (`README.md` + 9 docs under `docs/`) completed and updated with approved decisions.
- Brand name, domain, and legal jurisdiction intentionally deferred.

### Current Implementation Progress (Updated)
- **Monorepo skeleton (`package.json`, `packages/shared`, `apps/web`, `apps/ai-service`, `infrastructure`, `tests`)** scaffolded inside `C:\Users\Lenovo\Downloads\uman_portfolio_submission`.
- **Phase 3 (Database Architecture)** SQL migrations (`0001_initial_schema.sql` + `0002_rls_and_security.sql`) created locally with all 20 required tables, RLS policies, anti-tampering triggers, and safe views. *(Not yet applied to any live Supabase instance.)*
- **Phase 4 (Auth & Authorization)** Supabase SSR client/server/middleware helpers, register/login/logout/forgot/reset/callback flows, profile updates, Upstash Redis rate-limit integration point, RBAC, and MFA `AAL2` helpers implemented. *(Awaiting real Supabase env vars for live auth testing.)*
- **Phase 5 (Public Marketplace)** Homepage, `/explore`, all 5 category routes (`/categories/saas`, `ai-tools`, `mobile-apps`, `ecommerce`, `websites`), `/listings/[slug]`, `/how-it-works`, and `/pricing` built with clearly labelled sample data and strict no-false-verified-badge enforcement.
- **Phase 6 (Seller Dashboard — Completed locally)** Full 8-step submission/edit wizard (`ListingWizard`), draft saving & review submission, listing management (pause/archive/delete draft), incoming confidential access-request review, real-query seller analytics (grouped by currency), received offers/counteroffers/accept/decline controls (MFA `AAL2`), verification center with request submission & safe connection metadata, real `recent activity` overview, and seller settings with MFA factor count.
- **Phase 7 (Buyer Dashboard — Completed locally)** All 6 routes (`/dashboard/buyer`, `/saved`, `/offers`, `/messages`, `/acquisitions`, `/settings`), saved businesses, recently viewed tracking, side-by-side comparison (up to 4 listings), confidential access requests, mutual NDA acceptance modal, participant-only messaging, purchase offers/counteroffers/withdraw (MFA `AAL2`), and acquisition stage tracker (no escrow).
- **Phases 8–14 (Completed locally; awaiting Staging credentials & legal review):**
  - **Phase 8:** All 9 `/admin/*` routes with strict MFA `AAL2` layout & server action checks, report management, audit log filtering.
  - **Phase 9:** Revenue metric calculator (MRR strictly from recurring subscriptions), Stripe & Razorpay HMAC webhook signature verifiers & routes, modular connector metadata, badge freshness/scope model.
  - **Phase 10:** FastAPI AI Intelligence Engine (`valuation`, `due_diligence`, `nl_search`, `compare`, `assistant`) with S2S HMAC auth, PII redaction, prompt-injection detection, and stdlib unit tests.
  - **Phase 11:** Configurable plans catalog, entitlement checks, capped commission calculator, checkout API boundary (Free Beta active).
  - **Phase 12:** Private R2 storage security module (quarantine UUID keys, magic-byte validation, ClamAV `clean` gate), presign/download API boundaries, deal milestones & immutable document access logs.
  - **Phase 13:** Per-request CSP nonce + `X-Request-Id` + `private, no-store` cache headers on sensitive routes, CSRF same-origin helper, scrubbed JSON logger, local load-test harness.
  - **Phase 14:** Cloud Run `Dockerfile`, `infrastructure/DEPLOYMENT.md`, `docs/launch-readiness-checklist.md`, `/api/v1/health/live` & `/ready`.

### Phase 1 — Foundation, Auth & Security Skeleton
- Initialize **monorepo** structure (`apps/web`, `apps/ai-service`, `.github/workflows`).
- Configure TypeScript strict mode, ESLint, Prettier, Ruff/pytest (Python), Zod, Pydantic, and `.env.example` (no secrets committed).
- Provision separate **Staging** and **Production** environments (**Supabase Pro with PITR** for Prod, Cloudflare R2, **Upstash Redis**, **Resend**, Vercel, **Google Cloud Run** project ready).
- Set up CI pipeline: type-check, lint, unit tests, dependency audit, secret scanning.
- Implement core database migrations (`profiles`, `user_roles`, `audit_logs`) with **RLS enabled from migration #1**.
- Implement Supabase Auth via SSR cookies (`@supabase/ssr`), signup/login/logout, email verification (via **Resend**), MFA enrollment & step-up (`AAL2`) enforcement (**mandatory for admins; recommended for sellers; mandatory for sensitive financial operations**), and RBAC middleware.
- Configure Upstash Redis rate limiting helper, security headers (CSP, HSTS, X-Frame-Options), structured logger with `X-Request-Id`, and baseline audit log writer.
- **Exit Criteria:** Users can sign up/in securely with MFA support; CI passes; negative RLS tests prove User A cannot read User B's rows.

### Phase 2 — Core Marketplace & Listings (MVP Browse + Create)
- Database migrations: `listings`, `listing_private_details`, `listing_attributes`, `listing_media`, `watchlists`, `listing_reports`.
- Seller listing creation wizard supporting all **7 asset categories** with validated category-specific attributes.
- Public R2 media upload flow (presigned PUT, MIME/size checks, clean public thumbnails).
- Public marketplace browse page with filters (category, price, MRR, verification tier, search) + SEO-friendly detail pages showing redacted metrics only.
- Submission → Moderator Review Queue → Publish workflow (audited).
- **Exit Criteria:** End-to-end listing creation, moderation approval, public discovery, and confirmed zero leakage of `listing_private_details`.

### Phase 3 — Revenue Verification & Virtual Data Room
- Database migrations: `revenue_connections`, `revenue_snapshots`, `data_room_documents`, `access_requests`, `nda_acceptances`, `webhook_events`.
- Deploy private Python **FastAPI** service + background worker + **self-hosted ClamAV** on **Google Cloud Run** with S2S authentication (HMAC/JWT + Cloud Run IAM) and health probes.
- Build **Revenue Provider Adapter** interface; launch **Stripe** read-only integration + **manual document review** + webhook verification + periodic sync worker + anomaly checks (clearly tagging `provider_verified` vs `document_verified` vs `self_reported`).
- **Evaluate Razorpay** (read-only API capabilities, webhook signature flow, INR settlement/refund edge cases, and seller UX) for Indian businesses.
- Build private **Cloudflare R2 Virtual Data Room**: quarantine presigned uploads, magic-byte check, **self-hosted ClamAV** malware scanning, clean status gate, short-lived download URLs, download audit logs.
- Implement click-wrap mutual NDA acceptance + seller approval workflow unlocking private details & data room.
- **Exit Criteria:** Verified Stripe MRR charts display accurately; unapproved buyers are blocked from private details/files at both API and RLS levels; Razorpay evaluation report documented.

### Phase 4 — AI-Powered Valuation Estimates & Quality Scoring
- Database migration: `ai_valuations`.
- Implement deterministic baseline valuation engine per asset category in FastAPI.
- Integrate **OpenAI API** using Structured Outputs, PII redaction, prompt-injection delimiters, sanity clamps, Upstash Redis caching (`input_hash`), and strict cost/rate caps.
- Build AI valuation estimate UI (low/mid/high range, implied multiple, drivers, risks, improvement tips, confidence badge, prominent **"Estimate — Not Verified Financial Information"** disclaimer).
- Add automated listing spam/quality scoring to assist moderators.
- **Exit Criteria:** Valuation returns structured, explainable estimates within <10s p95; AI outputs never modify `verification_tier` or `revenue_snapshots`; prompt-injection test suite passes; cost limits verified.

### Phase 5 — Secure Messaging, Offers & Deals *(Free Beta)*
- Database migrations: `message_threads`, `thread_participants`, `messages`, `offers`, `deals`, `deal_events`, `notifications`.
- Build NDA-respecting in-app messaging threads (sanitized text, pagination, unread counts, **Resend** email notifications, report/freeze controls).
- Build formal offer, counter-offer, accept, and decline workflow (transactional + idempotent + **MFA `AAL2` required** + audited).
- Build simple deal milestone tracker (transfer checklist only — **no escrow or funds custody implemented**).
- **Exit Criteria:** Complete buyer-to-seller journey works smoothly during free beta from discovery through accepted offer and transfer tracking.

### Phase 6 — Launch Hardening, Monitoring & Scale Readiness
- Confirm Razorpay rollout decision (if approved from Phase 3 evaluation) and plan additional connectors (Lemon Squeezy, Paddle, Shopify, RevenueCat, GA4).
- Add observability dashboards, error tracking, uptime monitors, and alerting rules.
- Verify **Supabase Pro + PITR** and encrypted off-platform backups; run **first restore drill**.
- Complete security checklist review (OWASP Top 10, CSP audit, Upstash Redis rate-limit stress test, bundle secret scan, ClamAV signature auto-update check, optional third-party pentest).
- Complete legal review of Terms of Service, Privacy Policy, and mutual NDA template once brand name, domain, and jurisdiction are finalized.
- **Exit Criteria:** Green launch checklist, tested restore drill, verified monitoring alerts, go-live approval.

### Phase 7 — Post-Launch Expansion & Monetization (Future)
- Introduce **success fees** and **subscriptions** after validating free beta traction.
- Organization/team buyer workspaces (PE funds, micro-PE, broker teams).
- Dynamic PDF watermarking in data room.
- Dedicated search engine (Typesense/OpenSearch) if traffic warrants.
- Saved searches, deal alerts, buyer proof-of-funds verification, and expanded revenue connectors.

---

## 2. Key Architectural Risks & Mitigations

| Risk | Severity | Mitigation |
| :--- | :--- | :--- |
| **Fake revenue / fraud damaging brand trust** | High | Never blend self-reported & verified metrics; prioritize API connectors; human moderation queue before publishing. |
| **Confidential data leak from misconfigured RLS or R2** | Critical | Physical table split (`listing_private_details`), automated negative RLS CI tests, private default-deny R2 bucket, short-lived signed URLs. |
| **FastAPI operational complexity for a small team** | Medium | Keep FastAPI narrowly scoped to AI, verification sync, anomaly checks, and doc parsing; keep standard CRUD in Next.js BFF. |
| **Uncontrolled OpenAI costs or hallucinated valuations** | Medium | Hybrid deterministic formula + LLM explanation, hard sanity clamps, Redis caching, strict rate limits, budget caps. |
| **Serverless Postgres connection exhaustion** | Medium | Use Supabase transaction pooler (Supavisor) from day one and enforce cursor pagination + indexes. |
| **Malware inside uploaded financial documents** | High | Quarantine prefix + magic-byte validation + **self-hosted ClamAV** scan before downloads allowed; monitor ClamAV memory and signature updates. |
| **Escrow / funds custody complexity** | Medium | **Do not implement escrow** inside the platform; keep the platform focused on verification, discovery, communication, and deal workflow. |

---

## 3. Approved Architectural Decisions & Deferred Items

### Approved Decisions
| # | Decision Area | Approved Choice |
| :--- | :--- | :--- |
| 1 | Repository Architecture | **Monorepo** (`apps/web` + `apps/ai-service`) |
| 2 | Core Architecture Pattern | **Modular monolith** (Next.js BFF) + isolated Python FastAPI service |
| 3 | FastAPI Hosting (Preferred Future) | **Google Cloud Run** |
| 4 | Redis Provider | **Upstash Redis** |
| 5 | Transactional Email | **Resend** |
| 6 | Malware Scanning | **Self-hosted ClamAV** |
| 7 | Initial Revenue Verification | **Stripe** read-only API + **manual document review** |
| 8 | India Revenue Verification | **Evaluate Razorpay** for Indian businesses |
| 9 | Monetization Strategy | **Free beta** first; introduce **success fees and subscriptions** later |
| 10 | Production Database Backup | **Supabase Pro with PITR** |
| 11 | MFA Policy | **Required for admins**; **recommended for sellers**; **required (`AAL2`) for sensitive financial operations** |
| 12 | Escrow | **Not implemented** (no custody of acquisition funds) |
| 13 | AI Valuation Guardrail | **AI estimates are never treated as verified financial information** |

### Intentionally Deferred Items
- **Brand name & domain** (using working project name `BUSINESS-MARKETPLACE` for now)
- **Legal jurisdiction** (to be decided before legal review of Terms, Privacy Policy, and NDA template)
- **Razorpay adoption decision** (pending technical & business evaluation in Phase 3)

---

## 4. Assumptions Made in This Documentation

- **Multi-role accounts:** One user account can both buy and sell (no duplicate accounts required).
- **Currency handling:** Store all money in integer minor units + ISO 4217 currency code; USD is the default display currency initially (INR/multi-currency UX evaluated alongside Razorpay).
- **Anonymous-by-default listings:** Sellers can hide their domain/product name publicly until a buyer is approved and signs the NDA.
- **No escrow:** The platform does **not** implement escrow or hold acquisition funds.
- **Direct R2 uploads:** Large files bypass Vercel's serverless request body limits via short-lived presigned URLs.
- **External AI privacy:** OpenAI API usage complies with non-training API terms and receives only PII-redacted data; outputs are strictly estimates.
- **Legal templates:** NDA, Terms of Service, and Privacy Policy references are placeholders requiring qualified legal review once jurisdiction is chosen.
- **No application code yet:** No packages have been installed, no secrets/credentials created, and no external accounts or deployments touched.
