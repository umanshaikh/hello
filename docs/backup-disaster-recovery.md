# Backup & Disaster Recovery Plan

## 1. Recovery Objectives

Targets scale with business maturity. Proposed **initial Production targets**:

| Tier | Data / Service | RPO (Max Data Loss) | RTO (Max Downtime) |
| :--- | :--- | :--- | :--- |
| **Tier 1 (Critical)** | Supabase Pro PostgreSQL with PITR (users, listings, NDAs, offers, deals, audit logs) | <= 15 minutes (PITR enabled in Prod) | <= 1 – 2 hours |
| **Tier 1 (Critical)** | Cloudflare R2 Private Bucket (data room documents & contracts) | Near-zero (versioning + periodic cross-bucket/region backup copy) | <= 2 – 4 hours |
| **Tier 2 (Important)** | Next.js Web/BFF (Vercel) & FastAPI / ClamAV (Google Cloud Run) | 0 (stateless, rebuilt from GitHub monorepo) | <= 15 – 30 minutes |
| **Tier 3 (Ephemeral)** | Upstash Redis (cache, rate limits, non-durable locks) | Acceptable rebuild from Postgres | <= 15 minutes |

*(Approved decision: Production uses **Supabase Pro with Point-in-Time Recovery (PITR)** enabled.)*

---

## 2. Backup Strategy by Component

### 2.1 Supabase Pro PostgreSQL (with PITR)
- **Automated Daily Backups:** Enabled on Production Supabase Pro project.
- **Point-in-Time Recovery (PITR):** Approved for Production — allows restoring the database to any specific second before accidental deletion or a bad migration.
- **Off-Platform Encrypted Export (Defense in Depth):** Scheduled encrypted logical backup (`pg_dump`) stored in a separate restricted backup bucket (different account/region from primary R2 if feasible) with immutable retention / object lock.
- **Migration Safety:** Every schema migration is version-controlled, tested in Staging first, backward-compatible where possible (expand-and-contract pattern), and has a documented rollback plan.

### 2.2 Cloudflare R2 (Documents & Media)
- **Soft Delete First:** User deletions set `deleted_at` in Postgres first; physical R2 object deletion runs via delayed cleanup job (e.g., 30-day retention for legal/dispute safety unless GDPR erasure requires immediate purge).
- **Bucket Versioning / Backup Sync:** Periodically replicate critical private data room objects to a secondary backup bucket (encrypted, write-once/lifecycle-managed) to protect against accidental bulk deletion or credential compromise.
- **No Shared Credentials:** Application runtime keys can upload/read/write inside assigned buckets, never delete buckets or modify bucket lifecycle policies.

### 2.3 Application Code & Infrastructure Config
- **Source Code:** Protected GitHub repository (`main` branch protected, signed commits optional).
- **Secrets & Environment Config:** Document every required environment variable name (never values!) in `.env.example` and a secure team password/secret manager so a fresh environment can be rebuilt rapidly.
- **Infrastructure-as-Code (Phase 2+):** Version Cloudflare/FastAPI deployment configs and Supabase SQL migrations in Git.

### 2.4 Upstash Redis
- Treated as **ephemeral** for caches and rate limits.
- Durable job payloads (e.g., pending revenue syncs, ClamAV scans, audit events) are backed by PostgreSQL state rows (`status = 'queued'` / `scan_status = 'quarantined'`) so jobs can be replayed cleanly if Redis restarts or is replaced.

---

## 3. Disaster Scenarios & Recovery Playbooks

| Scenario | Immediate Action | Recovery Steps |
| :--- | :--- | :--- |
| **Accidental Data Deletion / Bad Migration** | Freeze affected write endpoints (maintenance banner / feature flag). | Identify exact UTC timestamp prior to error → restore via Supabase PITR into a clean instance (or recover affected tables) → verify integrity & RLS → re-enable writes → write post-mortem. |
| **Compromised API Key / Secret Leak** | **Revoke and rotate immediately** (priority #1). | Rotate leaked key in provider + secret manager → inspect `audit_logs` & provider logs for unauthorized usage → redeploy affected services → notify impacted users/authorities if data accessed. |
| **Next.js / Vercel Deployment Regression** | Trigger instant rollback in Vercel to previous known-good deployment. | Investigate PR commit on Staging, fix forward, re-run CI checks before redeploying. |
| **FastAPI / OpenAI / Cloud Run Outage** | Circuit breaker opens automatically; core marketplace stays online. | Show friendly "AI valuation estimate temporarily unavailable — try again shortly" message. Queue requests for retry once healthy. |
| **Ransomware / Malicious Upload Alert (ClamAV)** | Quarantine affected listing & disable download URL generation. | Confirm file never exited quarantine; purge infected R2 object; audit uploader account & related listings. |
| **Full Primary Region / Provider Outage** | Update status page & communicate clearly with users. | Follow provider failover guidance; if prolonged, restore latest encrypted Postgres dump + R2 backup into secondary project/region. |

---

## 4. Backup Testing & Restore Drills

Unverified backups are **not** backups.

- **Monthly (Automated/Light Check):** Confirm backup jobs succeeded, check backup file sizes and checksums, alert immediately on any missed backup.
- **Quarterly (Hands-On Restore Drill):** Restore the latest Production snapshot into an **isolated temporary Staging environment**, verify:
  - Row counts & foreign-key integrity on core tables.
  - RLS policies are active and still block cross-user reads.
  - Audit log chain integrity.
  - Sample R2 document checksums match `data_room_documents.sha256_checksum`.
  - Document exact measured time taken (actual RTO) and destroy the temporary restore environment afterward.

---

## 5. Incident Response Basics

1. **Detect & Alert:** Monitoring/user report flags anomaly or outage.
2. **Triage & Contain:** Assign incident lead, stop active damage (revoke keys, freeze accounts/listings, rollback bad release).
3. **Investigate:** Use `request_id`, `audit_logs`, and provider logs to determine scope and root cause.
4. **Recover & Verify:** Restore service carefully and verify security controls before lifting restrictions.
5. **Communicate:** Transparent status updates (and timely breach notification if required by GDPR/applicable law).
6. **Post-Mortem (Blameless):** Record timeline, root cause, and concrete action items to prevent recurrence.
