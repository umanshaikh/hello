# Scalability Strategy

## 1. Guiding Philosophy

Design for **horizontal scalability** from day one without over-engineering infrastructure before traffic justifies it. Keep every compute tier **stateless** so scaling means adding instances, not rewriting code.

---

## 2. Scaling Stages

| Stage | Target Scale | Architecture Adjustment |
| :--- | :--- | :--- |
| **Stage 1: MVP & Free Beta** | 0 – 10k users, < 1k active listings | Single Vercel Next.js project (monorepo `apps/web`), FastAPI + worker + self-hosted ClamAV on **Google Cloud Run**, **Supabase Pro with PITR** (single Postgres primary + pooled connections), **Upstash Redis**, **Resend**, Cloudflare R2 & CDN |
| **Stage 2: Growth** | 10k – 100k users, 1k – 10k listings | Autoscale FastAPI Cloud Run instances (2–6+ replicas), separate Cloud Run worker/ClamAV scaling pool, tuned Upstash Redis read caching & stale-while-revalidate, Postgres index tuning + connection pooling (Supavisor/PgBouncer), read replica for heavy analytics/admin queries |
| **Stage 3: Global Scale** | 100k+ users, 10k+ listings, high search/AI load | Dedicated search engine (Typesense / Meilisearch / OpenSearch) synced from Postgres, CDN edge caching for public pages across regions, partitioned `audit_logs` & `revenue_snapshots`, multi-region Google Cloud Run FastAPI deployment + LLM gateway with fallback models |

---

## 3. Horizontal Scaling by Layer

### 3.1 Edge & CDN (Cloudflare)
- Serve all static assets, public listing images (R2 public bucket), and public SEO landing pages from Cloudflare's global edge.
- Cache anonymous `GET /api/v1/listings` responses briefly (e.g., 30–60s with `stale-while-revalidate`) using normalized query cache keys so search spikes rarely hit PostgreSQL.

### 3.2 Frontend & BFF (Next.js on Vercel)
- **Stateless Compute:** Zero in-memory session state or local disk writes. All state lives in Supabase Postgres, Redis, or R2.
- Automatically scales serverless/edge functions horizontally with traffic.
- Use **React Server Components** + incremental static regeneration (ISR / `revalidateTag`) for published listing pages — invalidate tag only when a listing is edited, paused, or verified.

### 3.3 AI & Specialized Services (Python FastAPI on Google Cloud Run)
- Strictly stateless HTTP containers deployed to **Google Cloud Run** with autoscaling (`min_instances` tunable to avoid cold starts for active beta/prod traffic).
- **Scale API, Workers, and ClamAV separately:**
  - *FastAPI service* handles valuation estimates (never verified financial data) and anomaly checks.
  - *Background worker + self-hosted ClamAV* process slow jobs (revenue backfills, PDF text extraction, malware scanning) with isolated memory/CPU limits so virus definition reloads and PDF parsing never degrade user-facing latency.
- **OpenAI Rate Limit & Cost Control:**
  - Use async HTTP clients with retry + exponential backoff + jitter for `429`/`5xx`.
  - Cache valuation outputs in Upstash Redis + Postgres keyed by `input_hash` so repeated clicks don't re-call OpenAI.
  - Support model tiering (fast/cost-effective model for listing spam scoring; stronger reasoning model for full valuation explanations).

### 3.4 Database (Supabase PostgreSQL)
- **Connection Pooling:** Always connect serverless Next.js functions through Supabase's **transaction pooler (Supavisor/PgBouncer)** to avoid exhausting Postgres connection limits during traffic spikes.
- **Query Discipline:** Cursor pagination everywhere (never large `OFFSET`), explicit column projections, composite indexes matching filter patterns, zero N+1 queries.
- **Read Replicas (Stage 2+):** Route read-heavy public browse, reporting, and admin audit searches to a read replica while keeping writes and authorization checks on the primary.
- **Table Partitioning (Stage 3):** Partition high-growth append-only tables (`audit_logs`, `revenue_snapshots`, `webhook_events`) by month so queries and archival stay fast.
- **Search Offloading (Stage 3):** Start with PostgreSQL FTS + `pg_trgm` (zero extra infra). Move to Typesense/Meilisearch/OpenSearch only when search latency > 200ms or faceted ranking needs exceed Postgres.

### 3.5 Object Storage (Cloudflare R2)
- Zero backend bandwidth bottleneck: browsers upload and download directly to/from R2 via short-lived presigned URLs.
- R2 has zero egress fees, making global document downloads and public screenshot serving cost-predictable at scale.

### 3.6 Upstash Redis (Cache, Rate Limits & Locks)
- **Hot Caches:** Featured listings, category counts, platform benchmark multiples, valuation `input_hash` cache.
- **Rate Limits:** Atomic Lua/script sliding-window counters (no race conditions across multiple server instances).
- **Distributed Locks:** Prevent duplicate concurrent revenue syncs for the same `connection_id` or duplicate valuation runs for the same `input_hash`.
- **Fail-Safe Strategy:** If Upstash Redis is briefly degraded:
  - *Read caches* gracefully fall back to Postgres.
  - *High-cost AI/auth rate limits* **fail closed** (or fall back to conservative strict limit) to protect security and AI budget.

---

## 4. Performance Targets (SLOs)

| Metric | Target |
| :--- | :--- |
| Marketplace Public Page Load (LCP) | < 1.5s globally (p75) |
| Public Read API (`GET /listings`) | < 200ms (p95) |
| Authenticated Write API | < 400ms (p95) |
| AI Valuation (Cached) | < 300ms |
| AI Valuation (Uncached) | < 10s (p95) or async `202` job |
| Core Marketplace Availability | >= 99.9% monthly uptime |

---

## 5. Observability Foundation

To scale safely, measure before optimizing:
- **Structured Logs:** JSON logs correlated via `X-Request-Id` across Next.js and FastAPI.
- **Metrics:** Request latency (p50/p95/p99), error rates, Postgres connection pool usage, slow query alerts, Redis hit rate, queue depth, OpenAI latency/token spend, R2 upload failure rate.
- **Error Tracking:** Centralized exception monitoring (e.g., Sentry — TBD) with PII scrubbing enabled.
- **Alerting:** Automated alerts for 5xx spikes, queue backlogs, failed revenue sync surges, OpenAI spend thresholds, and unusual download/rate-limit spikes.
