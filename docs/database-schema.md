# Database Schema

## 1. Design Principles

- **Engine:** Supabase PostgreSQL (15+ / 16+; **Pro tier with PITR** planned for Production).
- **Primary Keys:** UUIDv4 (or UUIDv7 when available) on all externally visible records to prevent sequential ID enumeration.
- **Timestamps:** `timestamptz` stored strictly in UTC (`created_at`, `updated_at`, optional `deleted_at` for soft deletes).
- **Money & Precision:** Store monetary amounts as **`bigint` minor units** (e.g., cents: `$12,500.00` = `1250000`) plus an ISO 4217 `currency_code` (`char(3)`, default `'USD'`). Never use floating-point types (`float`/`double`) for money.
- **Tenant & User Isolation:** Every user- or deal-scoped table has **Row Level Security (RLS) enabled** with default-deny semantics (`NO POLICY` = denied).
- **Extensibility:** Common listing fields live on `listings`; category-specific fields live in validated `listing_attributes` (`jsonb`) so all 7 asset categories are supported cleanly.
- **Immutability:** Financial snapshots, accepted offers, NDA acceptances, and audit logs are append-only.

---

## 2. Implemented Migration Tables (20 Core Tables)

The SQL migrations in [supabase/migrations/0001_initial_schema.sql](../supabase/migrations/0001_initial_schema.sql) and [supabase/migrations/0002_rls_and_security.sql](../supabase/migrations/0002_rls_and_security.sql) implement these exact 20 tables:

1. `profiles` — Public/account profile extending `auth.users`
2. `user_roles` — Multi-role assignment (`buyer`, `seller`, `moderator`, `admin`)
3. `listings` — Public-safe marketplace listing fields only
4. `listing_private_details` — Confidential URLs, legal entity, real name, transfer notes
5. `listing_attributes` — Category-specific JSONB metadata
6. `business_metrics` — Aggregate KPI time series (MRR, ARR, churn, margin, traffic)
7. `revenue_connections` — Read-only provider metadata (`secret_ref` never exposed to clients)
8. `revenue_snapshots` — Period financial snapshots (no customer PII)
9. `business_verifications` — Verification review requests, statuses, and evidence summaries
10. `data_room_documents` — Private R2 file metadata + self-hosted ClamAV scan status gate
11. `access_requests` — Buyer requests to unlock confidential listing details/data room
12. `nda_acceptances` — Append-only mutual NDA evidence records
13. `conversations` — Buyer–seller conversation threads per listing
14. `messages` — Thread messages with moderation status
15. `offers` — Formal buyer offers & counter-offers (immutable pricing history via `parent_offer_id`)
16. `deals` — Accepted deal lifecycle tracker (**no escrow custody columns**)
17. `subscriptions` — Future monetization table (defaults to `free_beta` during launch)
18. `notifications` — In-app notification inbox
19. `webhook_events` — Inbound webhook idempotency & replay guard
20. `audit_logs` — Append-only security & compliance audit trail

*(Note: Migration `0003_buyer_features_and_security_fixes.sql` adds two buyer-tracking tables — `saved_listings` and `recently_viewed_listings` — plus hardened RLS policies, `protect_offer_fields`/`protect_deal_fields` immutability triggers, `accept_offer_atomic()` MFA-checked RPC, and `log_actor_audit_event()` safe audit RPC.)*

*(Note: Migration `0004_admin_trust_ai_monetization_dealroom.sql` adds 9 tables for Phases 8–12: `listing_reports`, `verification_badges`, `ai_valuations`, `subscription_plans`, `featured_placements`, `billing_transactions`, `commission_records`, `deal_milestones`, and `document_access_logs`, bringing the total to **31 RLS-protected tables**.)*

---

## 3. Entity-Relationship Diagram

```mermaid
erDiagram
    PROFILES ||--o{ USER_ROLES : has
    PROFILES ||--o{ LISTINGS : sells
    PROFILES ||--o{ WATCHLISTS : saves
    PROFILES ||--o{ ACCESS_REQUESTS : submits
    PROFILES ||--o{ NDA_ACCEPTANCES : signs
    PROFILES ||--o{ OFFERS : makes
    PROFILES ||--o{ THREAD_PARTICIPANTS : joins
    PROFILES ||--o{ MESSAGES : sends
    PROFILES ||--o{ AUDIT_LOGS : triggers

    LISTINGS ||--|| LISTING_ATTRIBUTES : details
    LISTINGS ||--o{ LISTING_MEDIA : displays
    LISTINGS ||--o{ BUSINESS_METRICS : tracks
    LISTINGS ||--o{ REVENUE_CONNECTIONS : connects
    LISTINGS ||--o{ REVENUE_SNAPSHOTS : records
    LISTINGS ||--o{ BUSINESS_VERIFICATIONS : verifies
    LISTINGS ||--o{ DATA_ROOM_DOCUMENTS : stores
    LISTINGS ||--o{ ACCESS_REQUESTS : receives
    LISTINGS ||--o{ NDA_ACCEPTANCES : requires
    LISTINGS ||--o{ CONVERSATIONS : hosts
    LISTINGS ||--o{ OFFERS : attracts
    PROFILES ||--o{ SUBSCRIPTIONS : holds
    PROFILES ||--o{ NOTIFICATIONS : receives

    REVENUE_CONNECTIONS ||--o{ REVENUE_SNAPSHOTS : generates
    CONVERSATIONS ||--o{ MESSAGES : contains
    OFFERS ||--o| DEALS : becomes
```

---

## 3. Core Table Definitions

### 3.1 Identity, Roles & Future Organization Readiness

#### `profiles`
Extends Supabase's managed `auth.users` (1:1 via `id`).
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | References `auth.users(id)` |
| `display_name` | `text` | Public handle (not necessarily legal name) |
| `avatar_key` | `text` | R2 public bucket object key |
| `bio` | `text` | Optional short profile |
| `country_code` | `char(2)` | ISO 3166-1 alpha-2 |
| `buyer_verified` | `boolean` | Default `false` (future funds/ID verification) |
| `mfa_enabled_snapshot` | `boolean` | Informational mirror for fast UI gating (source of truth is Supabase Auth) |
| `status` | `text` | `active`, `restricted`, `suspended`, `deleted` |
| `created_at` / `updated_at` | `timestamptz` | UTC timestamps |

#### `user_roles`
Explicit role assignment table (never store authoritative roles in user-editable profile columns or client metadata).
| Column | Type | Notes |
| :--- | :--- | :--- |
| `user_id` | `uuid` FK | References `profiles(id)` |
| `role` | `text` | `buyer`, `seller`, `moderator`, `admin`, `auditor` |
| `granted_by` | `uuid` FK | Nullable for self-selected `buyer`/`seller` defaults |
| `created_at` | `timestamptz` | UTC |
| **PK** | `(user_id, role)` | Prevents duplicates |

*(Future tenant expansion: `organizations` and `organization_members` tables can be added in Phase 3 for PE firms, acquisition funds, and broker teams without breaking existing `user_id` ownership.)*

---

### 3.2 Listings & Asset Metadata

#### `listings`
Core marketplace entity covering all 7 asset categories.
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | Generated UUID |
| `slug` | `text` UNIQUE | SEO-friendly public slug |
| `seller_id` | `uuid` FK | References `profiles(id)` |
| `organization_id` | `uuid` NULL | Reserved for future org/team tenancy |
| `category` | `text` | Enum/CHECK: `saas`, `ai_tool`, `micro_saas`, `website`, `mobile_app`, `ecommerce`, `digital_product` |
| `title` | `text` | Public listing headline (can be anonymized) |
| `tagline` | `text` | Short 1-line summary |
| `description` | `text` | Sanitized plain text / safe Markdown |
| `is_confidential` | `boolean` | If `true`, domain/brand hidden until NDA approval |
| `public_summary_metrics` | `jsonb` | Cached redacted headline metrics (read-optimized) |
| `asking_price_minor` | `bigint` | Minor units (e.g., cents) |
| `currency_code` | `char(3)` | Default `'USD'` |
| `mrr_minor` | `bigint` | Latest monthly recurring revenue (optional for non-recurring assets) |
| `ttm_revenue_minor` | `bigint` | Trailing 12-month revenue |
| `ttm_profit_minor` | `bigint` | Trailing 12-month net profit / SDE |
| `verification_tier` | `text` | `self_reported`, `document_verified`, `provider_verified` |
| `last_verified_at` | `timestamptz` | When metrics were last synced or reviewed |
| `nda_required` | `boolean` | Default `true` for confidential details & data room |
| `status` | `text` | `draft`, `pending_review`, `changes_requested`, `published`, `under_offer`, `sold`, `paused`, `rejected`, `archived` |
| `published_at` | `timestamptz` | Nullable |
| `search_vector` | `tsvector` | Generated for PostgreSQL full-text search |
| `created_at` / `updated_at` / `deleted_at` | `timestamptz` | UTC timestamps |

#### `listing_private_details`
**Strict table-level separation** so confidential URLs, repo names, legal entity names, and seller notes can *never* accidentally leak in public listing API queries.
| Column | Type | Notes |
| :--- | :--- | :--- |
| `listing_id` | `uuid` PK/FK | References `listings(id)` |
| `business_name` | `text` | Actual product/company name |
| `website_url` | `text` | Real URL |
| `legal_entity` | `text` | Optional entity name |
| `transfer_assets_summary` | `text` | Domains, repos, social accounts, supplier contracts |
| `seller_reason` | `text` | Detailed reason for selling |
| `updated_at` | `timestamptz` | UTC |

#### `listing_attributes`
Category-specific validated JSON attributes (validated by Zod in BFF and Pydantic in FastAPI).
| Column | Type | Notes |
| :--- | :--- | :--- |
| `listing_id` | `uuid` PK/FK | References `listings(id)` |
| `schema_version` | `int` | Supports evolving category fields |
| `attributes` | `jsonb` | e.g., `tech_stack`, `churn_rate_bps`, `active_customers`, `traffic_monthly`, `app_store_id`, `fulfillment_model`, `refund_rate_bps` |
| `updated_at` | `timestamptz` | UTC |

#### `listing_media`
Public, sanitized images/screenshots only (stored in R2 **public** bucket).
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | |
| `listing_id` | `uuid` FK | References `listings(id)` |
| `object_key` | `text` | R2 public bucket key |
| `media_type` | `text` | `thumbnail`, `screenshot`, `chart_export` |
| `alt_text` | `text` | Accessibility |
| `sort_order` | `int` | Display order |
| `scan_status` | `text` | `pending`, `clean`, `rejected` |
| `created_at` | `timestamptz` | UTC |

---

### 3.3 Revenue Verification

#### `revenue_connections`
Tracks connected read-only revenue providers. **Sensitive credentials are NEVER stored in plaintext columns.**
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | |
| `listing_id` | `uuid` FK | References `listings(id)` |
| `provider` | `text` | Initially `stripe`, `manual`; `razorpay` (under evaluation for Indian businesses); future `lemonsqueezy`, `paddle`, `shopify`, `revenuecat` |
| `external_account_id` | `text` | Non-secret provider account ID |
| `secret_ref` | `text` | Encrypted envelope reference / Vault secret ID (server-only, never exposed to client or RLS user roles) |
| `scope_verified` | `text` | Confirms **read-only** permissions |
| `status` | `text` | `pending`, `active`, `sync_error`, `revoked`, `disconnected` |
| `last_synced_at` | `timestamptz` | Last successful sync |
| `last_error_code` | `text` | Non-sensitive error code |
| `created_at` / `updated_at` | `timestamptz` | UTC |

#### `revenue_snapshots`
Immutable time-series records (monthly/daily) used for charts, trust badges, and AI valuations.
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | |
| `listing_id` | `uuid` FK | References `listings(id)` |
| `connection_id` | `uuid` FK NULL | Null when self-reported/document-verified |
| `period_start` | `date` | Start of period (UTC) |
| `period_end` | `date` | End of period (UTC) |
| `currency_code` | `char(3)` | ISO 4217 |
| `gross_revenue_minor` | `bigint` | Minor units |
| `refunds_minor` | `bigint` | Minor units |
| `net_revenue_minor` | `bigint` | Minor units |
| `mrr_minor` | `bigint` | Nullable (for subscription businesses) |
| `active_customers` | `int` | Aggregate count only — **zero customer PII** |
| `churn_rate_bps` | `int` | Basis points (e.g., `320` = `3.20%`) |
| `source_tier` | `text` | `self_reported`, `document_verified`, `provider_verified` |
| `anomaly_flags` | `jsonb` | Output of anomaly detector (e.g., spike > 300%, refund surge) |
| `created_at` | `timestamptz` | Append-only |

---

### 3.4 AI Valuations

#### `ai_valuations`
Stores every valuation run with full explainability and auditability. **Critical rule:** Records in `ai_valuations` are **estimates only** — they must **never** overwrite `listings.verification_tier` or populate `revenue_snapshots`.
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | |
| `listing_id` | `uuid` FK | References `listings(id)` |
| `requested_by` | `uuid` FK | References `profiles(id)` |
| `input_hash` | `text` | SHA-256 of sanitized input snapshot (for caching/deduplication) |
| `currency_code` | `char(3)` | ISO 4217 |
| `baseline_low_minor` | `bigint` | Deterministic formula lower bound |
| `baseline_high_minor` | `bigint` | Deterministic formula upper bound |
| `estimated_low_minor` | `bigint` | Final AI-adjusted lower bound (clamped) |
| `estimated_mid_minor` | `bigint` | Final midpoint |
| `estimated_high_minor` | `bigint` | Final upper bound (clamped) |
| `implied_multiple` | `numeric(6,2)` | e.g., `3.40` (x annual profit or ARR) |
| `multiple_basis` | `text` | `annual_profit`, `arr`, `mrr`, `ttm_revenue` |
| `confidence_score` | `numeric(4,3)` | `0.000`–`1.000` (penalized if self-reported) |
| `key_drivers` | `jsonb` | Structured positive factors |
| `risk_factors` | `jsonb` | Structured risk flags |
| `recommendations` | `jsonb` | Actionable tips to raise valuation |
| `summary` | `text` | Human-readable explanation |
| `model_version` | `text` | e.g., `valuation-v1` + OpenAI model ID |
| `prompt_version` | `text` | Version tag for reproducibility |
| `status` | `text` | `queued`, `completed`, `failed` |
| `created_at` | `timestamptz` | Append-only |

---

### 3.5 Virtual Data Room, Access Control & NDAs

#### `data_room_documents`
Metadata for private files stored in the Cloudflare R2 **private** bucket.
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | |
| `listing_id` | `uuid` FK | References `listings(id)` |
| `uploaded_by` | `uuid` FK | References `profiles(id)` |
| `object_key` | `text` UNIQUE | Unguessable key, e.g., `listings/{id}/{doc_uuid}` |
| `original_filename` | `text` | Sanitized display name (never used as filesystem/R2 path!) |
| `doc_category` | `text` | `pnl`, `tax_return`, `bank_statement`, `traffic_report`, `tech_overview`, `legal_contract`, `other` |
| `mime_type` | `text` | Server-verified MIME type |
| `size_bytes` | `bigint` | Verified against actual uploaded object size |
| `sha256_checksum` | `text` | Integrity verification |
| `access_level` | `text` | `approved_nda`, `final_offer_only`, `admin_review_only` |
| `scan_status` | `text` | `pending_upload`, `quarantined`, `scanning`, `clean`, `infected`, `rejected` |
| `ai_summary` | `text` | Optional PII-redacted summary generated by FastAPI |
| `created_at` / `deleted_at` | `timestamptz` | Soft delete supported |

#### `access_requests`
Tracks buyer requests to unlock confidential details & data room documents.
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | |
| `listing_id` | `uuid` FK | References `listings(id)` |
| `buyer_id` | `uuid` FK | References `profiles(id)` |
| `message` | `text` | Buyer intro / proof-of-funds note |
| `status` | `text` | `pending`, `approved`, `rejected`, `revoked` |
| `reviewed_by` | `uuid` FK NULL | Seller or admin |
| `reviewed_at` | `timestamptz` | Nullable |
| `expires_at` | `timestamptz` | Optional time-boxed access |
| `created_at` / `updated_at` | `timestamptz` | |
| **Unique** | `(listing_id, buyer_id)` | One active request per buyer per listing |

#### `nda_acceptances`
Append-only legal evidence record of mutual NDA acceptance.
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | |
| `listing_id` | `uuid` FK | References `listings(id)` |
| `buyer_id` | `uuid` FK | References `profiles(id)` |
| `nda_version` | `text` | Version identifier (e.g., `mutual-nda-v1.0`) |
| `nda_document_hash` | `text` | SHA-256 of exact NDA text accepted |
| `accepted_at` | `timestamptz` | Server-assigned UTC timestamp |
| `ip_hash` | `text` | Hashed IP (privacy-friendly audit evidence) |
| `user_agent` | `text` | Browser metadata |

---

### 3.6 Secure Messaging, Offers & Deals

#### `conversations` & `messages`
- `conversations`: `id`, `listing_id`, `buyer_id`, `seller_id`, `status` (`open`, `closed`, `frozen`), `last_message_at`, `created_at`, `updated_at`.
- `messages`: `id`, `conversation_id`, `sender_id`, `body` (plain text/sanitized Markdown), `attachment_doc_id` (nullable FK to `data_room_documents`), `moderation_status` (`clean`, `flagged`, `hidden`), `read_at`, `created_at`.

#### `offers` & `deals`
- `offers`: `id`, `listing_id`, `buyer_id`, `seller_id`, `parent_offer_id` (for counter-offers), `amount_minor`, `currency_code`, `structure` (`all_cash`, `seller_financing`, `earnout`, `mixed`), `terms_summary`, `expires_at`, `status` (`submitted`, `countered`, `accepted`, `declined`, `withdrawn`, `expired`), `created_at`, `updated_at`.
- `deals`: `id`, `listing_id`, `accepted_offer_id` UNIQUE, `buyer_id`, `seller_id`, `agreed_price_minor`, `currency_code`, `stage` (`loi_signed`, `due_diligence`, `asset_transfer`, `completed`, `cancelled`, `disputed`), `created_at`, `updated_at`, `closed_at`. *(No escrow custody or payment-holding columns are implemented in the platform.)*

#### `business_metrics`, `business_verifications` & `subscriptions`
- `business_metrics`: Aggregate KPI time series (`listing_id`, `metric_date`, `mrr_minor`, `arr_minor`, `monthly_profit_minor`, `gross_margin_bps`, `churn_rate_bps`, `active_customers`, `monthly_visitors`, `source_tier`).
- `business_verifications`: Review requests & verification evidence audit (`listing_id`, `requested_by`, `verification_type`, `provider`, `status`, `reviewed_by`, `reviewer_notes`, `evidence_summary`, `verified_at`, `expires_at`).
- `subscriptions`: Future monetization plans (`user_id`, `plan_code` defaulting to `free_beta`, `status`, `provider`, `external_subscription_id`, `currency_code`, `price_minor`, billing period timestamps).

---

### 3.7 Platform Operations, Safety & Auditing

*(Monetization note: Phase 1–6 launches as a **free beta**. Billing, subscription, and success-fee tables will be designed separately before monetization launches.)*

#### `watchlists`
`(user_id, listing_id)` PK, `created_at`.

#### `listing_reports`
User-submitted fraud/spam/policy reports (`id`, `listing_id`, `reporter_id`, `reason`, `details`, `status`, `assigned_to`, `resolution_note`, `created_at`, `resolved_at`).

#### `notifications`
In-app notification queue (`id`, `user_id`, `type`, `payload`, `read_at`, `created_at`).

#### `webhook_events`
Idempotency & replay guard for inbound webhooks (`provider`, `external_event_id`, `received_at`, `processed_at`, `status`). PK on `(provider, external_event_id)`.

#### `audit_logs` (Append-Only)
Critical security & compliance trail. Application database roles have **`INSERT` only (no `UPDATE` or `DELETE`)**; only restricted admin/auditor roles can `SELECT`.
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` PK | |
| `actor_id` | `uuid` NULL | User who acted (null for system/cron) |
| `actor_role` | `text` | Role at time of action |
| `action` | `text` | e.g., `listing.published`, `document.downloaded`, `nda.signed`, `role.changed`, `offer.accepted` |
| `resource_type` | `text` | Table/entity name |
| `resource_id` | `uuid` NULL | Target entity ID |
| `request_id` | `text` | Correlates with logs/traces |
| `ip_hash` | `text` | Salted hash of client IP |
| `metadata` | `jsonb` | Before/after diff (with **secrets/PII scrubbed**) |
| `created_at` | `timestamptz` | UTC, partitioned monthly at scale |

---

## 4. Row Level Security (RLS) Strategy

Every table in the `public` schema must run `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`.

| Table | `anon` (Public) | `authenticated` User | `moderator` / `admin` |
| :--- | :--- | :--- | :--- |
| `profiles` | Read public subset (via safe view) | Read/update own row (cannot change `status` or roles!) | Read all; update `status` via server service role |
| `user_roles` | Deny | Read own roles only | Managed strictly via server service role + audit |
| `listings` | `SELECT` where `status = 'published'` & `deleted_at IS NULL` | Same + full CRUD on own drafts (`seller_id = auth.uid()`) | Review/update via server service role |
| `listing_private_details` | **Deny** | Seller owner, OR approved buyer (`access_requests.status = 'approved'` AND NDA accepted if required) | Read via server service role |
| `revenue_connections` | **Deny** | Seller reads non-secret metadata only (via safe view; `secret_ref` never selectable!) | Admin metadata view only |
| `revenue_snapshots` | `SELECT` for `published` listings (aggregate only) | Seller + approved buyer | Read all |
| `ai_valuations` | Deny (summary exposed only if seller opts in via `listings`) | Seller owner; buyers only if seller marks public/shared | Read all |
| `data_room_documents` | **Deny** | Seller owner; approved buyer **only** if `scan_status = 'clean'`, NDA accepted, and `access_level` matches | Read via server service role |
| `access_requests` | **Deny** | Buyer sees own; Seller sees requests for their listings | Read all |
| `nda_acceptances` | **Deny** | Buyer sees own; Seller sees for their listings (insert-only) | Read all |
| `message_threads` / `messages` | **Deny** | Only users present in `thread_participants` | Moderator only on reported/disputed threads |
| `offers` / `deals` | **Deny** | Only `buyer_id` or `seller_id` on that record | Admin read-only for disputes |
| `audit_logs` | **Deny** | **Deny** | Read via restricted server role / auditor view |

> **Golden Rule:** Never allow client-supplied role fields or `service_role` keys in browser code. Always expose `profiles` and `revenue_connections` public/safe subsets through curated SQL views or explicit column selection (`SELECT id, display_name...`), never `SELECT *`.

---

## 5. Indexing & Search Strategy

- **Browse/Filter Indexes:** Composite B-tree indexes on `listings (status, category, asking_price_minor)`, `(status, mrr_minor DESC)`, `(status, verification_tier, published_at DESC)`.
- **Full-Text Search:** GIN index on `listings.search_vector` (covering `title`, `tagline`, `category`, `description`) plus `pg_trgm` GIN index for typo-tolerant search.
- **Foreign Key & Time-Series Indexes:** Indexes on all FK columns (`seller_id`, `listing_id`, `buyer_id`, `thread_id`) and `(listing_id, period_start DESC)` on `revenue_snapshots`, `(thread_id, created_at DESC)` on `messages`.
- **Audit Logs:** Index on `(created_at DESC)`, `(actor_id, created_at DESC)`, and `(resource_type, resource_id)`. Partition monthly by `created_at` once volume exceeds tens of millions of rows.
