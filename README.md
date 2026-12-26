# BUSINESS-MARKETPLACE

A professional, global marketplace (inspired by TrustMRR) for buying and selling online businesses and digital assets — with verified revenue metrics, AI-powered valuations (clearly labeled as estimates, never verified financial data), secure due-diligence data rooms, and protected buyer–seller communication.

> **Project Status:** Architecture & documentation phase only. Application code, package installation, database provisioning, and deployments have **not** started yet.
>
> **Naming Note:** `BUSINESS-MARKETPLACE` is the working project name. Final brand name, domain, and legal jurisdiction are intentionally deferred.

---

## Supported Asset Categories

1. **SaaS Businesses**
2. **AI Tools**
3. **Micro-SaaS Products**
4. **Websites** (content, affiliate, lead-gen, directories)
5. **Mobile Applications** (iOS / Android)
6. **E-commerce Businesses** (DTC, Shopify, marketplace stores)
7. **Digital Products** (templates, courses, plugins, Notion/Figma packs, datasets)

---

## Planned Technology Stack

| Layer | Technology | Primary Responsibility |
| :--- | :--- | :--- |
| **Frontend** | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui | Public marketplace UI, SEO pages, authenticated buyer/seller/admin dashboards |
| **Core Backend (BFF)** | Next.js API Route Handlers (`/api/v1/*`) | Auth/session checks, RBAC, input validation, rate limiting, audit logging, storage presigning, orchestration |
| **AI & Specialized Services** | Python FastAPI | AI valuations, revenue verification/anomaly checks, document parsing, fraud/spam scoring |
| **Database** | Supabase PostgreSQL (Pro + PITR in Prod) + Row Level Security (RLS) | Primary relational store, strict user & tenant isolation, append-only audit logs |
| **Authentication** | Supabase Auth | Email/password, OAuth, magic links, MFA (TOTP), JWT + rotating refresh tokens |
| **Object Storage** | Cloudflare R2 | Separate buckets for sanitized public media and private due-diligence documents |
| **Malware Scanning** | Self-hosted ClamAV | Scans quarantined document uploads before data room release |
| **AI Provider** | OpenAI API | Structured valuation estimates, listing enrichment, document summarization |
| **Transactional Email** | Resend | Auth/notification emails, NDA confirmations, deal updates |
| **Cache / Rate Limits** | Upstash Redis | API rate limiting, hot-read caching, idempotency keys, background job coordination |
| **Edge & Hosting** | Cloudflare, Vercel, Google Cloud Run (preferred for FastAPI) | DNS/WAF/DDoS/TLS, global frontend hosting, private stateless Python API & worker hosting |
| **Source Control & CI/CD** | GitHub (Actions, Dependabot, Secret Scanning) | Version control, automated checks, security scanning, preview deployments |

---

## Documentation Index

Start with [Project Overview](docs/project-overview.md) and read in order:

1. [docs/project-overview.md](docs/project-overview.md) — Vision, asset types, personas, core journeys, scope boundaries, and success metrics.
2. [docs/system-architecture.md](docs/system-architecture.md) — Modular component diagram, responsibilities, communication flows, and environment layout.
3. [docs/database-schema.md](docs/database-schema.md) — Proposed PostgreSQL tables, relationships, ER diagram, RLS policies, and indexing strategy.
4. [docs/api-documentation.md](docs/api-documentation.md) — REST API conventions, Next.js BFF endpoints, internal FastAPI endpoints, error model, and rate limits.
5. [docs/security-architecture.md](docs/security-architecture.md) — Defense-in-depth controls, auth/RBAC, secrets management, R2 document security, OWASP mitigations, and audit logging.
6. [docs/threat-model.md](docs/threat-model.md) — STRIDE-based threat analysis covering revenue spoofing, IDOR, prompt injection, data room leaks, and abuse cases.
7. [docs/scalability-strategy.md](docs/scalability-strategy.md) — Horizontal scaling path from MVP to global traffic, caching, async processing, and database scaling.
8. [docs/backup-disaster-recovery.md](docs/backup-disaster-recovery.md) — RPO/RTO targets, backup strategy for Postgres/R2/Redis, restore drills, and incident response.
9. [docs/development-roadmap.md](docs/development-roadmap.md) — Phased delivery plan from foundation through production launch, plus architectural risks and open decisions.

---

## Planned Monorepo Layout (Future Phases)

```text
BUSINESS-MARKETPLACE/
├── README.md
├── docs/                       # Architecture & engineering documentation (current phase)
├── apps/                       # Future application code (not yet created)
│   ├── web/                    # Next.js (frontend + /api/v1 BFF routes)
│   └── ai-service/             # Python FastAPI (AI valuation, verification & ClamAV/doc workers)
└── .github/                    # Future CI/CD workflows (not yet created)
```

*(Monorepo + modular monolith architecture approved. See [docs/development-roadmap.md](docs/development-roadmap.md) for the full approved decision log and deferred items.)*

---

## Core Engineering Rules

- **Strict separation of concerns:** Browsers never call OpenAI, FastAPI, or privileged Supabase roles directly.
- **Zero secrets in source control:** All credentials live in platform secret managers and `.env.local` (gitignored); only `.env.example` placeholders are committed later.
- **Least privilege everywhere:** PostgreSQL RLS protects every user-owned table, R2 private buckets use short-lived presigned URLs, and revenue providers use read-only scopes.
- **Verify, don't blindly trust:** Distinguish `self_reported`, `document_verified`, and `provider_verified` revenue metrics clearly in the UI. **AI estimates are never treated as verified financial information.**
- **No in-house escrow:** The platform does not hold buyer/seller acquisition funds or implement escrow.
- **MFA where it matters:** Mandatory for admins/moderators; recommended for sellers; required for sensitive financial operations.
- **Launch lean:** Start with a free beta (Stripe + manual document review; evaluating Razorpay for Indian businesses), then introduce success fees and subscriptions later.
- **Beginner-friendly maintainability:** Explicit module boundaries, typed contracts (TypeScript + Zod + Pydantic), clear folder naming, and thorough documentation before implementation.
