# System Architecture

## 1. Architectural Style

We use a **Monorepo + Modular Monolith + Isolated AI Service** architecture:

- **Single Monorepo (`BUSINESS-MARKETPLACE`):** Houses `apps/web` and `apps/ai-service` together so shared documentation, API contracts, CI checks, and releases stay synchronized and beginner-friendly.
- **Modular Next.js Application (Web + BFF API):** Keeps early development fast and strongly typed in one TypeScript codebase, while separating features into strict domain modules (`auth`, `listings`, `verification`, `valuations`, `data-room`, `messaging`, `offers`, `admin`, `audit`).
- **Isolated Python FastAPI Service (Google Cloud Run):** Houses AI workflows (estimates only — never verified financial data), financial/statistical calculations, document parsing, and provider-data anomaly checks in Python's mature AI/data ecosystem.
- **Managed & Approved Infrastructure:** Supabase Pro with PITR (Postgres + Auth), Cloudflare (Edge/WAF + R2 storage), Vercel (Next.js hosting), Google Cloud Run (preferred FastAPI & worker hosting), Upstash Redis (cache + rate limiting + locks), Resend (transactional email), self-hosted ClamAV (malware scanning), and GitHub (CI/CD).

This avoids premature microservices overhead while preserving clean boundaries that scale horizontally later.

---

## 2. High-Level Architecture Diagram

```mermaid
flowchart TB
    User["Users (Buyers, Sellers, Admins)\nWeb & Mobile Browsers"]

    subgraph Edge["Edge Layer (Cloudflare)"]
        CF["DNS, TLS, WAF, DDoS,\nBot Protection, Edge Cache"]
    end

    subgraph WebLayer["Frontend & BFF Layer (Vercel)"]
        NextUI["Next.js App Router\nTypeScript, Tailwind, shadcn/ui"]
        NextAPI["Next.js API Route Handlers (/api/v1/*)\nAuth, RBAC, Zod Validation, Rate Limit,\nAudit Logging, Presign R2"]
    end

    subgraph AIService["Specialized Service Layer (Google Cloud Run - Private)"]
        FastAPI["Python FastAPI Service\nValuation Estimates, Verification Sync,\nAnomaly Detection, Doc Parsing"]
        Worker["Background Worker Process\n(Async Jobs / Sync / Orchestration)"]
        ClamAV["Self-Hosted ClamAV\n(Private Malware Scanner)"]
    end

    subgraph DataLayer["Data, Auth & Storage Layer"]
        Auth["Supabase Auth\n(JWT, OAuth, MFA)"]
        DB[("Supabase PostgreSQL (Pro + PITR)\n+ Row Level Security (RLS)")]
        Redis[("Upstash Redis\nRate Limits, Cache,\nIdempotency, Job Queue")]
        R2Public[("Cloudflare R2 (Public)\nSanitized Listing Media")]
        R2Private[("Cloudflare R2 (Private)\nData Room Docs & NDAs")]
    end

    subgraph External["External APIs (Least Privilege)"]
        OpenAI["OpenAI API\n(Structured Estimate Outputs)"]
        RevProviders["Revenue Providers\n(Stripe + Manual Review;\nRazorpay under evaluation)"]
        Email["Resend\n(Transactional Email)"]
    end

    User --> CF
    CF --> NextUI
    CF --> NextAPI
    CF --> R2Public

    NextUI --> NextAPI
    NextAPI --> Auth
    NextAPI --> DB
    NextAPI --> Redis
    NextAPI -->|"Signed S2S Request"| FastAPI
    NextAPI -->|"Presigned PUT/GET URLs"| R2Private
    NextAPI --> Email

    User -.->|"Direct Upload/Download\nvia Short-Lived Presigned URL"| R2Private

    FastAPI --> OpenAI
    FastAPI --> RevProviders
    FastAPI --> DB
    FastAPI --> Redis
    FastAPI -->|"Read Quarantined Files"| R2Private
    Worker --> ClamAV

    Worker --> FastAPI
    Worker --> Redis
    Worker --> DB
    Worker --> RevProviders
```

---

## 3. Component Responsibilities & Boundaries

| Component | Owns | MUST NOT Do |
| :--- | :--- | :--- |
| **Cloudflare Edge** | DNS, TLS 1.3, WAF rules, DDoS mitigation, coarse IP rate limits, CDN caching for public assets | Run business logic or authorize private data room access |
| **Next.js Frontend (`apps/web/src/app`, `components`)** | UI rendering, SEO pages, form UX, optimistic UI updates, shadcn/ui design system | Hold secrets, call OpenAI directly, call FastAPI directly, trust client-side role checks for security |
| **Next.js BFF API (`apps/web/src/app/api/v1`)** | Session verification, RBAC/ownership checks, Zod request validation, Redis rate limiting, CSRF checks, emitting audit logs, issuing R2 presigned URLs, calling FastAPI | Run heavy CPU/PDF/AI tasks inline or expose raw database errors to clients |
| **Python FastAPI (`apps/ai-service`) on Google Cloud Run** | Hybrid AI valuation estimates (never verified financial data), OpenAI API integration, revenue provider data normalization, anomaly/fraud detection, document text extraction & summarization, PII redaction | Accept direct unauthenticated browser traffic, hold frontend session cookies, overwrite verified financial snapshots, bypass audit logging |
| **Background Worker & Self-Hosted ClamAV** | Long-running or scheduled tasks: periodic revenue sync, ClamAV malware scanning of quarantined R2 uploads, stale draft cleanup, Resend email notification dispatch | Block user-facing HTTP requests or expose ClamAV port publicly |
| **Supabase Auth** | User identity, password hashing, OAuth exchanges, MFA (TOTP), JWT signing, refresh token rotation | Store arbitrary marketplace domain tables |
| **Supabase PostgreSQL (Pro + PITR in Prod)** | Authoritative data store, relational constraints, RLS tenant/user isolation, append-only audit logs, full-text search indexes | Store large binary files (PDFs, images, videos) |
| **Cloudflare R2** | Public sanitized listing media (separate bucket) and private confidential data room documents (private bucket, default deny) | Serve private files through permanent/public URLs |
| **Upstash Redis** | Rate-limit counters, hot read caching, valuation caching, distributed locks, idempotency keys, background job queue | Act as the primary source of truth for financial, deal, or user records |

---

## 4. Communication Patterns

### A. Browser → Next.js BFF (Synchronous HTTPS)
- Uses standard HTTPS with `HttpOnly`, `Secure`, `SameSite=Lax` auth cookies managed via `@supabase/ssr`.
- Mutations require origin verification (CSRF protection), Zod schema validation, and optional `Idempotency-Key` headers (critical for offers, messages, and listing creation).

### B. Next.js BFF → Supabase PostgreSQL
- **Normal user requests:** Use the **user-scoped Supabase client** carrying the caller's JWT so PostgreSQL **RLS policies** enforce row-level isolation automatically (defense in depth alongside application checks).
- **Privileged system operations** (e.g., writing immutable audit logs, moderator actions, webhook ingestion): Use the **service-role client** strictly inside dedicated server-only modules after explicit authentication, authorization, and signature checks.

### C. Next.js BFF → Python FastAPI (Service-to-Service)
- FastAPI is **never** called from the browser.
- Every internal request includes:
  - Service authentication header (short-lived HS256/RS256 internal JWT or HMAC-SHA256 request signature over timestamp + body hash).
  - `X-Request-Id` / `trace_id` for end-to-end distributed tracing.
  - `X-Actor-Id` for attribution (so FastAPI logs actions against the real user without trusting client-supplied headers).
- Strict HTTP timeouts (e.g., 5s for lightweight checks, 20–30s or async job IDs for AI valuation/document extraction).
- Circuit breaker / graceful fallback if FastAPI or OpenAI is temporarily unavailable (core marketplace browsing and messaging keep working!).

### D. Asynchronous Jobs (Queue-Based)
For slow or retry-prone operations, Next.js BFF enqueues a job and immediately returns `202 Accepted` with a `job_id`:
- AI valuation report generation (optional sync fast-path or async fallback).
- Revenue provider initial backfill & daily sync.
- Malware scanning of newly uploaded data room files.
- PDF text extraction & redaction.
- Email digests and notification delivery.

### E. Webhooks (External Providers → Backend)
- External services (initially **Stripe**; **Razorpay** under evaluation for Indian businesses; later Lemon Squeezy/Paddle) send webhooks to dedicated signed endpoints.
- Signature verified against raw body + timestamp tolerance window.
- Event ID persisted in `webhook_events` table for **strict idempotency** (replay protection).
- Processing handed off to a worker / FastAPI sync routine so the webhook returns `200 OK` fast.

### F. Direct File Uploads / Downloads (Browser ↔ Cloudflare R2)
1. Client asks BFF: "I want to upload `pnl-2026.pdf` (2.1 MB, `application/pdf`)."
2. BFF checks auth, ownership, allowed MIME type, max file size, and quota.
3. BFF creates a `documents` row with status `pending_upload` and returns a **short-lived presigned PUT URL** (e.g., 5 min expiry) scoped to an unguessable UUID object key inside a quarantine prefix (`quarantine/{listing_id}/{doc_uuid}`).
4. Browser uploads bytes directly to R2 (keeping large payloads off Vercel serverless limits).
5. Client notifies BFF (`upload-complete`); server verifies object exists & inspects actual content length / magic bytes, triggers malware scan, and only moves status to `available` once clean.
6. Downloads require passing auth + ownership/NDA check → BFF logs `document.downloaded` in `audit_logs` → returns a **short-lived presigned GET URL** (e.g., 60–120 seconds expiry) with `Content-Disposition: attachment`.

---

## 5. Proposed Modular Folder Structure (Future Implementation)

Keeping modules cleanly separated makes the codebase easy for new developers to understand:

```text
apps/web/src/
├── app/
│   ├── (public)/               # Marketplace browse, listing detail, SEO pages
│   ├── (auth)/                 # Login, signup, MFA, password reset
│   ├── (dashboard)/            # Buyer, Seller, and Admin dashboards
│   └── api/v1/                 # Versioned REST route handlers (BFF)
├── modules/                    # Domain modules (business logic lives here)
│   ├── auth/
│   ├── listings/
│   ├── verification/
│   ├── valuations/
│   ├── data-room/
│   ├── messaging/
│   ├── offers/
│   ├── admin/
│   └── audit/
├── components/ui/              # shadcn/ui components
└── lib/                        # Shared clients (supabase, redis, r2, logger, env)

apps/ai-service/app/
├── api/v1/                     # FastAPI routers (internal only)
├── core/                       # Config, S2S auth verification, logging, errors
├── services/
│   ├── valuation/              # Deterministic multiples + OpenAI prompt/schema
│   ├── verification/           # Revenue provider adapters & anomaly detection
│   ├── documents/              # PDF extraction, PII redaction, summarization
│   └── moderation/             # Spam/scam/quality scoring
└── workers/                    # Background job consumers
```

---

## 6. Key Data Flows Summary

### Flow 1: AI-Powered Valuation
1. Seller clicks **"Generate Valuation"** → `POST /api/v1/listings/{id}/valuations`.
2. Next.js BFF validates seller ownership + rate limit (e.g., max 5/hour per listing) + checks Redis cache (keyed by hash of listing inputs + revenue snapshot version).
3. If cache miss, BFF calls FastAPI `POST /internal/v1/valuations/estimate` with **sanitized, PII-stripped** financial metrics (no emails, customer names, or raw tokens).
4. FastAPI calculates a **deterministic baseline** (category-appropriate SDE/ARR/MRR multiple band adjusted by growth, churn, margin, age, verification tier).
5. FastAPI calls OpenAI with strict JSON schema output (Structured Outputs) to explain value drivers, risk factors, improvement tips, and narrative summary — never letting the LLM invent revenue numbers.
6. FastAPI runs sanity bounds checks on the output (e.g., clamp unrealistic multiples, flag contradictions).
7. Result is saved to `ai_valuations` table in Postgres (strictly separate from verified `revenue_snapshots`), cached in Upstash Redis, audited (`valuation.generated`), and returned to the UI labeled clearly as an **estimated range — never verified financial information**.

### Flow 2: Secure Buyer–Seller Messaging
1. Buyer has an approved access request (or listing allows pre-NDA questions with redacted identity).
2. Buyer sends message → `POST /api/v1/threads/{threadId}/messages`.
3. BFF validates thread membership (RLS also verifies!), rate-limits spam, sanitizes text (stored as plain text / safe escaped Markdown — no raw HTML), runs lightweight contact-leak/scam check (optional phase), persists to `messages`, writes notification event.
4. No external email addresses or phone numbers are exposed until both parties mutually choose to share or enter closing.

---

## 7. Environments & Promotion Flow

| Environment | Purpose | Data Policy | Deployment Trigger |
| :--- | :--- | :--- | :--- |
| **Local** | Developer machines | Synthetic seed data only; no prod keys | Manual local dev |
| **Staging / Preview** | PR testing, QA, security checks | Anonymized/synthetic data, separate Supabase project, R2 bucket & Redis DB | PR / `develop` branch |
| **Production** | Live global users | Real user data, Supabase Pro + PITR backups, WAF, mandatory MFA for admins & sensitive financial ops | Protected `main` branch + approval |

**Rule:** Never share Supabase projects, R2 buckets, Upstash Redis databases, Resend keys, or API keys across Staging and Production.
