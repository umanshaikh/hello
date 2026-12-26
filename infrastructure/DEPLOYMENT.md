# Deployment Architecture & Environment Promotion Guide

> **Status:** Prepared for Staging & Production rollout. **No deployments have been executed.** Do not mix credentials between Development, Staging, and Production.

## Component Hosting Matrix

| Component | Target Platform | Isolation & Security |
| :--- | :--- | :--- |
| **Next.js Frontend & BFF (`apps/web`)** | Vercel | HTTPS, per-request CSP nonce, preview deploys for PRs |
| **FastAPI AI Service (`apps/ai-service`)** | Google Cloud Run (private ingress) | Non-root container, IAM auth + HMAC-SHA256 S2S signatures |
| **ClamAV Malware Worker** | Google Cloud Run / isolated container | Private network only, auto-updated virus definitions |
| **Database & Auth** | Supabase PostgreSQL (**Pro + PITR** in Prod) | Separate Staging & Prod projects, RLS on all 29 tables |
| **Private/Public Object Storage** | Cloudflare R2 | Separate buckets (`marketplace-public-media`, `marketplace-private-dataroom`) |
| **Cache & Rate Limiting** | Upstash Redis | Separate DBs for Staging & Prod |
| **Transactional Email** | Resend | Verified SPF/DKIM/DMARC records on final domain |
| **Edge WAF / DDoS / CDN** | Cloudflare | TLS 1.3, Bot Management, coarse IP rate limits |

## Environment Separation Checklist
1. **Development (`local`):** Synthetic sample data only; `.env.local` gitignored.
2. **Staging:** Dedicated Supabase project, R2 buckets, Upstash DB, Stripe/Razorpay test keys, Cloud Run staging service.
3. **Production:** Dedicated Supabase **Pro + PITR** project, immutable encrypted off-platform backups, live keys in platform secret managers only, protected `main` branch.

## Rollback Plan
- **Web (Vercel):** Instant rollback to previous known-good deployment.
- **FastAPI (Cloud Run):** Traffic split back to prior container revision.
- **Database:** Expand-and-contract migrations only; restore via **Supabase PITR** into a fresh project if data corruption occurs.
