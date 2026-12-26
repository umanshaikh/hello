# API Documentation

## 1. Conventions & Standards

- **Base URL (Public BFF):** `/api/v1` (hosted on Next.js App Router on Vercel).
- **Base URL (Internal AI Service):** `/internal/v1` (FastAPI on private **Google Cloud Run** service — **never reachable directly by browsers**).
- **Format:** UTF-8 JSON (`application/json`).
- **Timestamps:** ISO 8601 UTC (e.g., `2026-12-23T06:30:00Z`).
- **Money:** Integer minor units + ISO 4217 currency code (`{ "amount_minor": 1500000, "currency_code": "USD" }` = `$15,000.00`).
- **Pagination:** Cursor-based (`?limit=20&cursor=<opaque_token>`) for listings, messages, and audit logs (avoids slow `OFFSET` queries and duplicate/missing items under live updates).
- **Idempotency:** Clients send `Idempotency-Key: <uuid>` on critical `POST` mutations (offers, access requests, valuation requests, listing creation).
- **Correlation:** Every response includes `X-Request-Id` for debugging and audit correlation.

### Standard Response Envelopes

**Success:**
```json
{
  "data": { "id": "..." },
  "meta": { "request_id": "req_01J...", "next_cursor": null }
}
```

**Error (Consistent, Safe — Never Leaks Stack Traces or SQL):**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Asking price must be a positive integer.",
    "details": [{ "field": "asking_price_minor", "issue": "must_be_positive" }],
    "request_id": "req_01J..."
  }
}
```

### Standard HTTP Status Codes
`200 OK` · `201 Created` · `202 Accepted` (async job queued) · `204 No Content` · `400 Bad Request` · `401 Unauthorized` · `403 Forbidden` · `404 Not Found` · `409 Conflict` · `413 Payload Too Large` · `422 Unprocessable Entity` · `429 Too Many Requests` (with `Retry-After`) · `500 Internal Server Error` · `503 Service Unavailable`.

---

## 2. Rate Limit Tiers (Upstash Redis-Backed)

| Tier | Applies To | Default Limit (Proposed) |
| :--- | :--- | :--- |
| **Auth Sensitive** | Signup, login, password reset, MFA verify | 5–10 req / min per IP + identifier |
| **Public Read** | Browse/search listings, public detail | 120 req / min per IP |
| **Authenticated Read** | Dashboards, messages, watchlists | 120 req / min per user |
| **Standard Write** | Draft edits, messages, reports, access requests | 30 req / min per user |
| **High-Cost / AI** | AI valuation runs, document extraction | 5 req / hour per listing (15 / day per user) |
| **File Operations** | Upload URL issuance, signed downloads | 20 req / min per user |
| **Webhooks** | Provider webhooks | Verified by HMAC signature + generous burst limit |

---

## 3. Public BFF Endpoints (Next.js `/api/v1`)

### 3.1 Auth & Profile
*(Core credential handling uses Supabase Auth SDK via SSR cookies; these endpoints manage marketplace profile data.)*
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/me` | User | Get current profile, roles, MFA status, unread counts |
| `PATCH` | `/me` | User | Update allowed profile fields (`display_name`, `bio`, `country_code`) |
| `POST` | `/me/avatar/presign` | User | Presigned upload URL for avatar image (public R2 bucket) |
| `GET` | `/users/:id/public-profile` | Public | Safe public profile summary (never exposes email/PII) |

### 3.2 Marketplace Discovery & Listings
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/listings` | Public | Search/filter published listings (`category`, `min_price`, `max_price`, `min_mrr`, `verification_tier`, `q`, `sort`, `cursor`) |
| `GET` | `/listings/:slugOrId` | Public | Public listing details + redacted revenue chart series (never returns `listing_private_details`) |
| `POST` | `/listings` | Seller | Create a draft listing |
| `GET` | `/listings/mine` | Seller | List all listings owned by authenticated seller (all statuses) |
| `PATCH` | `/listings/:id` | Owner | Update draft/editable listing fields & `listing_attributes` |
| `PUT` | `/listings/:id/private-details` | Owner | Create/update confidential business URL, name, transfer assets |
| `POST` | `/listings/:id/submit` | Owner | Validate completeness & move listing to `pending_review` |
| `POST` | `/listings/:id/pause` | Owner | Temporarily hide a published listing |
| `DELETE` | `/listings/:id` | Owner | Soft-delete draft or archived listing |
| `POST` | `/listings/:id/media/presign` | Owner | Issue presigned upload URL for public listing image |
| `POST` | `/listings/:id/watchlist` | User | Save listing to watchlist (`DELETE` removes) |

### 3.3 Revenue Verification
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/listings/:id/revenue-connections` | Owner (MFA AAL2) | Initiate read-only provider connection (Stripe initially; Razorpay under evaluation) |
| `GET` | `/listings/:id/revenue-connections` | Owner | View connection status & last sync (never returns tokens/secrets) |
| `POST` | `/listings/:id/revenue-connections/:connId/sync` | Owner | Trigger manual sync (returns `202 Accepted` + `job_id`) |
| `DELETE` | `/listings/:id/revenue-connections/:connId` | Owner (MFA AAL2) | Disconnect provider and purge encrypted secret reference |
| `GET` | `/listings/:id/revenue-snapshots` | Public/Owner | Redacted aggregate time-series for published listings; full detail for owner/approved buyer |
| `POST` | `/listings/:id/revenue-snapshots/manual` | Owner | Submit self-reported figures (explicitly tagged `self_reported`) |

### 3.4 AI Valuations
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/listings/:id/valuations` | Owner | Request AI valuation (`200` if cached/fast, `202` if queued) |
| `GET` | `/listings/:id/valuations` | Owner / Approved | List historical valuation runs for a listing |
| `GET` | `/valuations/:valuationId` | Owner / Approved | Retrieve specific valuation report & status |

### 3.5 Access Requests, NDAs & Virtual Data Room
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/listings/:id/access-requests` | Buyer | Request access to confidential details / data room |
| `GET` | `/listings/:id/access-requests` | Owner | View incoming buyer access requests |
| `PATCH` | `/access-requests/:requestId` | Owner | Approve, reject, or revoke access (audited) |
| `GET` | `/listings/:id/nda` | Buyer | Fetch current NDA version text & hash |
| `POST` | `/listings/:id/nda/accept` | Buyer | Record click-wrap NDA acceptance (creates append-only `nda_acceptances` row) |
| `GET` | `/listings/:id/private-details` | Owner / Approved+NDA | Retrieve confidential URL, name & transfer notes (audited) |
| `POST` | `/listings/:id/documents/presign-upload` | Owner | Reserve `data_room_documents` row & return 5-min presigned PUT URL (quarantine prefix) |
| `POST` | `/documents/:docId/confirm-upload` | Owner | Verify object metadata in R2 & kick off malware scan |
| `GET` | `/listings/:id/documents` | Owner / Approved+NDA | List clean data room documents matching buyer's `access_level` |
| `POST` | `/documents/:docId/download-url` | Owner / Approved+NDA | Audit-log download & return 60–120s presigned GET URL |
| `DELETE` | `/documents/:docId` | Owner | Soft-delete document & revoke access |

### 3.6 Messaging, Offers & Deals
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/threads` | User | List user's message threads with pagination |
| `POST` | `/listings/:id/threads` | Buyer | Open inquiry thread (respects NDA/seller rules) |
| `GET` | `/threads/:threadId/messages` | Participant | Fetch paginated message history |
| `POST` | `/threads/:threadId/messages` | Participant | Send sanitized message |
| `POST` | `/threads/:threadId/read` | Participant | Update `last_read_at` cursor |
| `POST` | `/listings/:id/offers` | Buyer (MFA AAL2) | Submit formal offer (with `Idempotency-Key`) |
| `GET` | `/offers` | User | List offers sent/received |
| `POST` | `/offers/:offerId/counter` | Buyer / Seller (MFA AAL2) | Submit counter-offer referencing `parent_offer_id` |
| `POST` | `/offers/:offerId/accept` | Seller (MFA AAL2) | Accept offer & create `deals` record (transactional, audited) |
| `POST` | `/offers/:offerId/decline` | Seller | Decline offer |
| `GET` | `/deals/:dealId` | Buyer / Seller | View deal room status & milestone timeline |

*(Note: `MFA AAL2` indicates step-up MFA verification is required for sensitive financial operations. AI valuation endpoints always return clearly labeled **estimates**, never verified financial figures.)*

### 3.7 Reports, Admin & Moderation
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/listings/:id/reports` | User | Report suspicious/fraudulent listing |
| `GET` | `/admin/review-queue` | Moderator/Admin | Pending listings, flagged docs, and open reports |
| `POST` | `/admin/listings/:id/decision` | Moderator/Admin | Approve, request changes, or reject listing (audited) |
| `POST` | `/admin/users/:id/status` | Admin | Restrict/suspend/restore user (audited) |
| `GET` | `/admin/audit-logs` | Admin/Auditor | Filtered, cursor-paginated immutable audit log search |

### 3.8 Inbound Webhooks
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/webhooks/stripe` | Signature | Verified Stripe billing/revenue events (Phase 3) |
| `POST` | `/webhooks/razorpay` | Signature | *Planned / under evaluation* for Indian business revenue verification |
| `POST` | `/webhooks/lemonsqueezy` | Signature | Future phase verified Lemon Squeezy events |
| `POST` | `/webhooks/paddle` | Signature | Future phase verified Paddle events |

---

## 4. Internal AI & Specialized Service Endpoints (FastAPI `/internal/v1`)

Protected by **service-to-service authentication** (short-lived signed internal JWT or HMAC-SHA256 + private network). Browsers can never call these directly.

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health/live` | Container liveness probe (no secrets/deps) |
| `GET` | `/health/ready` | Readiness probe (Redis/DB connectivity) |
| `POST` | `/valuations/estimate` | Run deterministic baseline + OpenAI Structured Output valuation on PII-stripped payload |
| `POST` | `/verification/sync` | Pull read-only revenue data from provider, compute monthly snapshots, run anomaly detection |
| `POST` | `/verification/analyze-anomalies` | Detect revenue spikes, refund surges, duplicate periods, inconsistent margins |
| `POST` | `/documents/extract-and-summarize` | Extract text from clean R2 PDF/CSV, redact PII, summarize key financial facts |
| `POST` | `/moderation/score-listing` | Score new/edited listing for spam, scam phrases, prohibited goods, or missing disclosures |

---

## 5. API Versioning & Evolution

- All endpoints start at `/v1`. Breaking changes require `/v2` with a documented deprecation window.
- OpenAPI schemas will be auto-generated from **Zod** (Next.js) and **FastAPI/Pydantic** (Python) once implementation begins, keeping frontend/backend contracts in sync.
