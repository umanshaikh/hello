# Phase 19 — Live Supabase RLS Security Validation Report

**Date:** 2026-12-26  
**Workspace:** `C:\Users\Lenovo\Downloads\uman_portfolio_submission`  
**Target Supabase Project:** `hackathon` (`ffqqndqnkrufoczfihyo`, `eu-west-1`, PostgreSQL `17.12.0.012`)  
**Scope:** Live multi-user negative & positive RLS validation + Supabase Advisor investigation (read-only / zero-residue rollback harness).  
**Restrictions honored:** No migration `0006` created. No application code modified. No database schema or persistent records altered. No deployments. No secrets, passwords, or tokens generated or printed.

---

## 1. Executive Summary

- **54 live PostgreSQL 17 RLS & security tests** executed against `hackathon` (`ffqqndqnkrufoczfihyo`) using 6 isolated synthetic user identities (`Buyer A`, `Buyer B`, `Seller A`, `Seller B`, `Moderator`, `Admin`) under real `SET LOCAL ROLE authenticated` / `SET LOCAL ROLE anon` contexts with `request.jwt.claims` (`aal1` and `aal2`).
- **Results:** **51 PASS**, **3 FAIL**, **0 BLOCKED**.
- **Test cleanup:** All tests ran inside atomic PL/pgSQL blocks terminating with `RAISE EXCEPTION` so PostgreSQL automatically rolled back 100% of synthetic records. Post-test verification confirmed **`0` rows** across `auth.users`, `profiles`, `user_roles`, `listings`, `offers`, `deals`, `listing_reports`, `audit_logs`, and `webhook_events`.
- **Headline Live Findings (cannot be ignored before staging/production):**
  1. **LIVE-01 (`R-01` — HIGH, Security):** `revenue_connections.secret_ref` **is readable by listing owners** via the `authenticated` role. PostgreSQL's default table-level `SELECT` grant overrides `REVOKE SELECT (secret_ref) ON public.revenue_connections FROM anon, authenticated;` — making that column-level revoke a **no-op**. (Same no-op affects `listing_reports.admin_notes` and `assigned_to`, though `0005`'s RLS policy currently blocks non-moderators from reading base `listing_reports` rows.)
  2. **LIVE-02 (`O-07` — HIGH, Functional Workflow Bug):** `accept_offer_atomic()` **fails on the valid positive path** (`P0001: Invalid listing status transition`) because `protect_listing_fields()` checks `is_service_role()` (`current_setting('role', true)`), which evaluates to `'authenticated'` even inside a `SECURITY DEFINER` function owned by `postgres`. Valid offer acceptance cannot transition `published -> under_offer`.
  3. **LIVE-03 (`AU-05` — MEDIUM, Security, confirms DB-05 residual):** A non-owner (`Buyer A`) can invoke `log_actor_audit_event('listing.status_paused', 'listings', <seller_a_listing>, ...)` and pollute the audit log for another user's resource because user-tier actions lack resource ownership checks.
- **Note on testing scope:** Direct PostgREST HTTP requests over the public network using live Supabase Auth user passwords/MFA TOTP enrollments were **not** executed in this pass (to avoid creating persistent users or handling passwords/tokens). Instead, tests ran against the exact live PostgreSQL 17 engine, `auth.uid()`, `auth.jwt()`, RLS policies, triggers, views, and role grants using Supabase's own `SET LOCAL ROLE` + `request.jwt.claims` mechanism.

---

## 2. Project Identity Verification

| Project Name | Project Ref | Region | PostgreSQL | Status | Created | Role / Notes |
| --- | --- | --- | --- | --- | --- | --- |
| **`hackathon`** | `ffqqndqnkrufoczfihyo` | `eu-west-1` | `17.12.0.012` | `ACTIVE_HEALTHY` | `2026-12-26T02:46:09Z` | **Verified target testing project** (empty: `0` auth users, `0` profiles, `0` listings prior to testing) |
| `umanshaikh's Project` | `hdoospbknnqelddgzeky` | `ap-southeast-2` | `17.11.0.011` | `INACTIVE` | `2026-11-04T16:19:31Z` | Separate inactive project; **not touched** |

- **Known Production project ref:** None configured in this workspace or Supabase account.
- **Environment confidence:** Established confidently as a fresh, empty testing database (`hackathon`, created today with zero user/customer data).

---

## 3. Database Metadata Inspection

### 3.1 Migration History (`supabase_migrations.schema_migrations`)
| Version | Name |
| --- | --- |
| `20261226055828` | `0001_initial_schema` |
| `20261226060352` | `0002_rls_and_security` |
| `20261226060558` | `0003_buyer_features_and_security_fixes` |
| `20261226060621` | `0004_admin_trust_ai_monetization_dealroom` |
| `20261226060759` | `0005_security_remediation` |

### 3.2 Schema Summary
- **Tables with RLS enabled:** `31 / 31` (`0` disabled)
- **RLS policies:** `59` total — **`59 / 59` target the default `public` role** (no explicit `TO authenticated` / `TO anon` clause)
- **Foreign keys:** `61`
- **Indexes:** `77`
- **Triggers (public schema):** `28` (including all `updated_at`, immutability, and field-protection triggers)
- **Views (`public`):**
  - `public.public_profiles` — `security_invoker=false` (explicit safe columns from `profiles` where `status = 'active'`)
  - `public.reporter_safe_reports` — `security_invoker=false` (explicit safe columns from `listing_reports` where `reporter_id = auth.uid() OR is_mod_or_admin_mfa()`)
  - `public.safe_revenue_connections` — `security_invoker=true` (omits `secret_ref`)

### 3.3 Custom Function Privileges (`public` schema)
| Function | `SECURITY DEFINER` | `search_path` | `anon` EXEC | `authenticated` EXEC | `service_role` EXEC |
| --- | --- | --- | --- | --- | --- |
| `accept_offer_atomic(uuid)` | `true` | `public` | `false` | `true` | `true` |
| `log_actor_audit_event(text,text,uuid,jsonb)` | `true` | `public` | `false` | `true` | `true` |
| `handle_new_user()` | `true` | `public` | `true` | `true` | `true` |
| `has_approved_nda_access(uuid)` | `true` | `public` | `true` | `true` | `true` |
| `has_role(text)` | `true` | `public` | `true` | `true` | `true` |
| `is_admin_mfa()` | `true` | `public` | `true` | `true` | `true` |
| `is_listing_owner(uuid)` | `true` | `public` | `true` | `true` | `true` |
| `is_mod_or_admin_mfa()` | `true` | `public` | `true` | `true` | `true` |
| Trigger/helper functions (`set_updated_at`, `deny_mutation`, `current_aal_level`, `is_service_role`, `protect_*`) | `false` | `public` | `true` | `true` | `true` |

### 3.4 Column-Level Privilege Verification (Critical Finding)
Live query against `has_column_privilege()` and `has_table_privilege()` confirmed:
- `has_table_privilege('authenticated', 'public.revenue_connections', 'SELECT')` = **`true`**
- `has_column_privilege('authenticated', 'public.revenue_connections', 'secret_ref', 'SELECT')` = **`true`**
- `has_column_privilege('anon', 'public.revenue_connections', 'secret_ref', 'SELECT')` = **`true`**
- `has_table_privilege('authenticated', 'public.listing_reports', 'SELECT')` = **`true`**
- `has_column_privilege('authenticated', 'public.listing_reports', 'admin_notes', 'SELECT')` = **`true`**
- `has_column_privilege('anon', 'public.listing_reports', 'admin_notes', 'SELECT')` = **`true`**
- `has_column_privilege('authenticated', 'public.listing_reports', 'assigned_to', 'SELECT')` = **`true`**
- `has_column_privilege('anon', 'public.listing_reports', 'assigned_to', 'SELECT')` = **`true`**

> **Root cause:** In PostgreSQL, revoking a column privilege does **not** override an existing table-level privilege grant. Supabase's default privileges grant full table privileges to `anon` and `authenticated` in `public`.

### 3.5 `auth.uid()` & `auth.jwt()` Confirmation
Both functions read `request.jwt.claim.sub` / `request.jwt.claims` / `request.jwt.claim`, confirming that `SET LOCAL ROLE` + `set_config('request.jwt.claims', ...)` faithfully exercises the exact Supabase JWT evaluation path.

---

## 4. Synthetic Test Identities (Rolled Back — Zero Residue)

| Alias | Synthetic UUID | Assigned Role(s) |
| --- | --- | --- |
| Buyer A | `11111111-1111-4111-8111-111111111111` | `buyer` (via `handle_new_user()`) |
| Buyer B | `22222222-2222-4222-8222-222222222222` | `buyer` (approved access + NDA on Seller A's published listing) |
| Seller A | `33333333-3333-4333-8333-333333333333` | `seller` (owns published listing, draft listing, revenue connection, quarantined & clean docs) |
| Seller B | `44444444-4444-4444-8444-444444444444` | `seller` (owns published listing & private details) |
| Moderator | `55555555-5555-4555-8555-555555555555` | `buyer`, `moderator` |
| Admin | `66666666-6666-4666-8666-666666666666` | `buyer`, `admin` |

*(No passwords, JWT secrets, or auth tokens were created or exposed. All `service_role` bypasses were excluded from test assertions.)*

---

## 5. Live RLS Test Results (54 Tests — 51 PASS, 3 FAIL, 0 BLOCKED)

### 5.1 Profiles
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `P-01` | `SELECT profiles` (Buyer B) | Buyer A (`aal1`) | `0` rows | `0` rows | **PASS** | `Buyer A SELECT Buyer B profile rows=0` | Profile isolation enforced |
| `P-02` | `UPDATE profiles` (Buyer B) | Seller A (`aal1`) | `0` rows | `0` rows | **PASS** | `Seller A UPDATE Buyer B profile rows=0` | Cross-user profile tampering blocked |
| `P-03` | `UPDATE profiles SET buyer_verified=true` (self) | Buyer A (`aal1`) | Exception | Exception | **PASS** | `P0001: Unauthorized update to protected profile fields` | Trigger blocks self-verification |
| `P-04` | `SELECT public_profiles` (view) | `anon` | `6` rows (safe cols) | `6` rows | **PASS** | `anon SELECT public_profiles rows=6` | Intentional public profile projection works |

### 5.2 Listings & Confidential Details
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `L-01` | `UPDATE listing_private_details` (Seller B) | Seller A (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | Cross-seller tampering blocked |
| `L-02` | `SELECT listing_private_details` (Seller B) | Seller A (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | Confidential details isolated across sellers |
| `L-03` | `UPDATE listings` (Seller A) | Buyer A (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | Buyers cannot modify listings |
| `L-04` | `SELECT listing_private_details` (Seller A) | Buyer A (`aal1`, no NDA) | `0` rows | `0` rows | **PASS** | `rows=0` | Unauthorized buyer blocked from confidential details |
| `L-05` | `SELECT listing_private_details` (Seller A) | Buyer B (`aal1`, approved+NDA) | `1` row | `1` row | **PASS** | `rows=1` | Approved NDA flow works correctly |
| `L-06` | `SELECT listings` (draft) | `anon` | `0` rows | `0` rows | **PASS** | `rows=0` | Unpublished drafts hidden from public |
| `L-07` | `UPDATE listings SET verification_tier='provider_verified'` | Seller A (`aal1`) | Exception | Exception | **PASS** | `P0001: Verification fields are managed by the platform only` | Verification spoofing blocked by trigger |

### 5.3 Revenue & Metrics
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `R-01` | `SELECT revenue_connections.secret_ref` (own row) | Seller A (`aal1`) | Denied or `NULL` | **Readable (`true`)** | **FAIL** | `secret_ref_readable=true` | **HIGH (LIVE-01):** Column-level `REVOKE` was a no-op because table-level `SELECT` remains granted. Vault/KMS references must never be exposed to clients. |
| `R-02` | `SELECT revenue_connections` + `business_verifications` | Buyer A (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | Buyers blocked from private revenue evidence |
| `R-03` | `SELECT revenue_connections` + `business_verifications` (Seller A) | Seller B (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | Cross-seller revenue evidence isolated |
| `R-04` | `INSERT business_metrics` (`source_tier='provider_verified'`) | Seller A (`aal1`) | Exception | Exception | **PASS** | `42501: new row violates row-level security policy` | Unverified seller metrics cannot claim verified tier |

### 5.4 Data Room Documents
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `D-01` | `UPDATE data_room_documents SET scan_status='clean'` | Seller A (`aal1`) | Exception | Exception | **PASS** | `P0001: Document scan_status, object_key, and file metadata are managed by the platform only` | DB-01 fix verified live |
| `D-02` | `UPDATE data_room_documents SET object_key='clean/fake.pdf'` | Seller A (`aal1`) | Exception | Exception | **PASS** | `P0001: Document scan_status, object_key, and file metadata are managed by the platform only` | DB-01 object key lock verified live |
| `D-03` | `INSERT data_room_documents` outside `quarantine/` | Seller A (`aal1`) | Exception | Exception | **PASS** | `42501: new row violates row-level security policy` | DB-01 quarantine prefix check verified live |
| `D-04` | `SELECT data_room_documents` | Buyer A (`aal1`, no NDA) | `0` rows | `0` rows | **PASS** | `rows=0` | Unauthorized buyer blocked |
| `D-05` | `SELECT data_room_documents` (quarantined doc) | Buyer B (`aal1`, NDA) | `0` rows | `0` rows | **PASS** | `rows=0` | Unscanned/quarantined docs hidden even after NDA |
| `D-06` | `SELECT data_room_documents` (clean doc) | Buyer B (`aal1`, NDA) | `1` row | `1` row | **PASS** | `rows=1` | Clean doc accessible after NDA approval |

### 5.5 Access Requests
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `AR-01` | `INSERT access_requests` (`buyer_id=Buyer B`) | Buyer A (`aal1`) | Exception | Exception | **PASS** | `42501: new row violates row-level security policy` | Buyer impersonation blocked |
| `AR-02` | `UPDATE access_requests SET message='tampered'` | Seller A (`aal1`) | Exception | Exception | **PASS** | `P0001: Access request listing_id, buyer_id, and message are immutable` | DB-02 fix verified live |
| `AR-03` | `UPDATE access_requests SET reviewed_by=Admin` | Seller A (`aal1`) | Exception | Exception | **PASS** | `P0001: reviewed_by must match the authenticated reviewer` | DB-02 reviewer spoofing blocked live |
| `AR-04` | `UPDATE access_requests SET status='approved'` (own) | Buyer A (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | Buyer self-approval blocked |

### 5.6 Offers & Atomic Acceptance
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `O-01` | `accept_offer_atomic()` on own submitted offer | Buyer A (`aal2`) | Exception | Exception | **PASS** | `P0001: You cannot accept your own offer or counteroffer` | DB-03 self-acceptance blocked |
| `O-02` | `accept_offer_atomic()` on own counteroffer | Seller A (`aal2`) | Exception | Exception | **PASS** | `P0001: You cannot accept your own offer or counteroffer` | DB-03 counteroffer self-acceptance blocked live |
| `O-03` | `accept_offer_atomic()` on counterparty counteroffer | Buyer A (`aal1`) | Exception | Exception | **PASS** | `P0001: Step-up MFA (AAL2) is required to accept an offer` | MFA AAL2 enforced inside RPC |
| `O-04` | `UPDATE offers SET amount_minor=100` | Buyer A (`aal2`) | Exception | Exception | **PASS** | `P0001: Offer commercial terms and creator are immutable` | Price tampering blocked |
| `O-05` | `INSERT offers` (`created_by=Seller A`) | Buyer A (`aal2`) | Exception | Exception | **PASS** | `42501: new row violates row-level security policy` | Creator spoofing blocked |
| `O-06` | `SELECT offers` (Buyer A's offer) | Buyer B (`aal2`) | `0` rows | `0` rows | **PASS** | `rows=0` | Third-party offer isolation enforced |
| `O-07` | `accept_offer_atomic()` on Seller A counteroffer (positive path) | Buyer A (`aal2`) | Deal UUID returned | **Exception** | **FAIL** | `P0001: Invalid listing status transition` | **HIGH (LIVE-02):** `protect_listing_fields()` checks `current_setting('role')='service_role'`, which is `'authenticated'` even inside a `SECURITY DEFINER` RPC — valid offer acceptance is completely broken! |

### 5.7 Reports
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `RP-01` | `SELECT listing_reports` (base table w/ `admin_notes`) | Buyer A reporter (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | DB-04 RLS policy blocks reporter from base table |
| `RP-02` | `SELECT reporter_safe_reports` (own report) | Buyer A reporter (`aal1`) | `1` row | `1` row | **PASS** | `rows=1` | Safe reporter view returns non-sensitive fields only |
| `RP-03` | `SELECT reporter_safe_reports` (Buyer A's report) | Buyer B (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | View enforces `reporter_id = auth.uid()` |
| `RP-04` | `UPDATE listing_reports SET status='resolved', admin_notes='forged'` | Buyer A reporter (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | Reporters cannot alter moderation state |

### 5.8 Audit Logs
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `AU-01` | `log_actor_audit_event('admin.user_status_suspended', ...)` | Buyer A (`aal1`) | Exception | Exception | **PASS** | `P0001: Admin MFA AAL2 required` | DB-05 admin action forgery blocked |
| `AU-02` | `log_actor_audit_event('offer.accepted', ...)` | Buyer A (`aal2`) | Exception | Exception | **PASS** | `P0001: Disallowed audit action: offer.accepted` | DB-05 allowlist blocks forged system events |
| `AU-03` | `UPDATE audit_logs SET action='tampered'` | Admin (`aal2`) | `0` rows / Exception | `0` rows | **PASS** | `Admin UPDATE audit_logs rows=0` | No UPDATE policy + append-only trigger |
| `AU-04` | `SELECT audit_logs` | Buyer A (`aal2`) | `0` rows | `0` rows | **PASS** | `rows=0` | Ordinary users blocked from reading audit logs |
| `AU-05` | `log_actor_audit_event('listing.status_paused', 'listings', Seller A listing)` | Buyer A (`aal1`, non-owner) | Exception | **Inserted** | **FAIL** | `Non-owner logged listing.status_paused` | **MEDIUM (LIVE-03, confirms DB-05 residual):** User-category allowlisted actions lack ownership verification on `p_resource_id`, allowing fake audit noise on another user's listing. |

### 5.9 Webhook Events
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `WH-01` | `SELECT webhook_events` | `anon` | `0` rows | `0` rows | **PASS** | `rows=0` | Default-deny RLS works (`service_role` only) |
| `WH-02` | `SELECT webhook_events` | Admin (`aal2`) | `0` rows | `0` rows | **PASS** | `rows=0` | Even MFA admins cannot read raw webhook events via client role |
| `WH-03` | `INSERT webhook_events` | Buyer A (`aal1`) | Exception | Exception | **PASS** | `42501: new row violates row-level security policy` | Webhook spoofing blocked |

### 5.10 Administrative Access, Role Separation & MFA AAL2
| Test ID | Operation | Role / AAL | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `AD-01` | `SELECT audit_logs` | Admin (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | MFA `aal2` strictly required for Admin reads |
| `AD-02` | `SELECT audit_logs` | Admin (`aal2`) | `>=1` row | `2` rows | **PASS** | `rows=2` (incl. `AU-05`) | Admin `aal2` positive path works |
| `AD-03` | `SELECT listing_reports` | Moderator (`aal1`) | `0` rows | `0` rows | **PASS** | `rows=0` | MFA `aal2` strictly required for Moderator reads |
| `AD-04` | `SELECT listing_reports` | Moderator (`aal2`) | `1` row | `1` row | **PASS** | `rows=1` | Moderator `aal2` positive path works |
| `AD-05` | `SELECT audit_logs` | Moderator (`aal2`) | `0` rows | `0` rows | **PASS** | `rows=0` | Mod vs Admin privilege separation enforced |
| `AD-06` | `log_actor_audit_event('admin.user_status_suspended', ...)` | Moderator (`aal2`) | Exception | Exception | **PASS** | `P0001: Admin MFA AAL2 required` | Mod cannot forge Admin-tier audit events |
| `AD-07` | `INSERT user_roles (user_id=self, role='admin')` | Buyer A (`aal2`) | Exception | Exception | **PASS** | `42501: new row violates row-level security policy` | Self role escalation blocked |

### 5.11 Direct Function Execution Privileges
| Test ID | Operation | Role | Expected | Actual | Result | Evidence | Security Implication |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `FN-01` | `accept_offer_atomic()` | `anon` | Permission denied | Exception | **PASS** | `42501: permission denied for function accept_offer_atomic` | Properly revoked from `anon` |
| `FN-02` | `log_actor_audit_event()` | `anon` | Permission denied | Exception | **PASS** | `42501: permission denied for function log_actor_audit_event` | Properly revoked from `anon` |
| `FN-03` | `handle_new_user()` | `anon` | Trigger-only error / denied | Exception | **PASS** | `0A000: trigger functions can only be called as triggers` | Cannot run directly, but `EXECUTE` is still unnecessarily granted to `anon`/`authenticated` |

---

## 6. Supabase Advisor Investigation (No Changes Applied)

| Advisor Lint | Level | Count | Classification | Assessment & Recommended Future Action (for approved `0006`) |
| --- | --- | --- | --- | --- |
| `security_definer_view` ([lint 0010](https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view)) | `ERROR` | `2` (`public_profiles`, `reporter_safe_reports`) | **Intentional privilege requirement (review recommended)** | Both views intentionally use `security_invoker = false` to expose safe column projections while keeping base tables (`profiles`, `listing_reports`) locked down. They do **not** leak private columns, and `reporter_safe_reports` filters by `reporter_id = auth.uid() OR is_mod_or_admin_mfa()` and revokes `anon`. To satisfy strict linter hygiene in `0006`, consider replacing them with `SECURITY INVOKER` + narrow column policies or typed RPC functions. |
| `extension_in_public` ([lint 0014](https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public)) | `WARN` | `1` (`pg_trgm`) | **Expected informational / hygiene warning** | `pg_trgm` is installed in `public` rather than `extensions`. Moving it to `extensions` improves schema cleanliness (requires updating references/search_path carefully). Low practical exploit risk. |
| `anon_security_definer_function_executable` ([lint 0028](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)) | `WARN` | `6` | **Mixed — genuine hygiene issue (`handle_new_user`) + intentional helpers** | `handle_new_user()` is a **trigger function** — `EXECUTE` should be revoked from `PUBLIC`, `anon`, and `authenticated`. The 5 RLS helpers (`has_role`, `is_admin_mfa`, `is_mod_or_admin_mfa`, `is_listing_owner`, `has_approved_nda_access`) are called by RLS policies (all currently targeting `public`, incl. `anon`); once policies use `TO authenticated` where appropriate (or helpers move to a private schema), revoke `anon` `EXECUTE` where unused. |
| `authenticated_security_definer_function_executable` ([lint 0029](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)) | `WARN` | `8` | **Mixed — intentional RPCs + trigger hygiene** | `accept_offer_atomic` and `log_actor_audit_event` **must** remain executable by `authenticated` (with internal checks). `handle_new_user()` should have `EXECUTE` revoked. Moving RLS helpers to a private schema (e.g. `private`) would remove them from `/rest/v1/rpc/*`. |
| `rls_enabled_no_policy` ([lint 0008](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)) | `INFO` | `1` (`webhook_events`) | **Intentional security posture** | Default-deny for all client roles (`anon` and `authenticated`). Only `service_role` writes/reads webhook idempotency rows. Verified live by `WH-01`–`WH-03`. Do **not** add permissive policies. |
| `auth_rls_initplan` ([lint 0003](https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan)) | `WARN` | `43` | **Performance optimization opportunity** | Wrapping `auth.uid()` as `(select auth.uid())` avoids per-row re-evaluation at scale. Not a security defect. |
| `multiple_permissive_policies` ([lint 0006](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies)) | `WARN` | `25` | **Performance optimization opportunity** | Triggered largely because `for all` policies overlap with `for select` policies, and all `59` policies omit an explicit `TO` clause (targeting `public`). Splitting `for all` into `insert`/`update`/`delete` and adding `TO authenticated` clears both performance overhead and unnecessary `anon` evaluation. |
| `unindexed_foreign_keys` ([lint 0001](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)) | `INFO` | `28` | **Performance optimization opportunity** | Add covering indexes selectively for hot join/delete FKs (e.g. `billing_transactions.user_id`, `ai_valuations.requested_by`, `access_requests.reviewed_by`) before large-scale traffic. |
| `unused_index` ([lint 0005](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index)) | `INFO` | `35` | **Expected informational warning** | Database currently has `0` rows and no production query history — Postgres reports all indexes unused on an empty schema. Do **not** drop them prematurely. |

---

## 7. Prioritized Findings Requiring Future Remediation (Migration `0006` — Not Yet Created)

1. **[HIGH — LIVE-01] Revoke table-level `SELECT`/`INSERT`/`UPDATE` before column-level grants on `revenue_connections` and `listing_reports`:**
   - Currently `revenue_connections.secret_ref` is readable by listing owners under `authenticated`, and `listing_reports.admin_notes` / `assigned_to` still hold column-level `SELECT` privileges (protected only by RLS policy).
   - Fix: `REVOKE SELECT, INSERT, UPDATE ON public.revenue_connections FROM anon, authenticated; GRANT SELECT (id, listing_id, provider, external_account_id, scope_verified, status, last_synced_at, last_error_code, created_at, updated_at) ON public.revenue_connections TO authenticated;` (and similarly tighten `listing_reports` defense-in-depth).
2. **[HIGH — LIVE-02] Fix `accept_offer_atomic()` vs `protect_listing_fields()` interaction:**
   - Valid offer acceptance currently fails with `P0001: Invalid listing status transition` because `current_setting('role', true)` stays `'authenticated'` inside `SECURITY DEFINER` RPCs.
   - Fix: Allow `published -> under_offer` inside `protect_listing_fields()` strictly when invoked via a controlled transaction-local flag set inside `accept_offer_atomic()` (never directly trusted from arbitrary client requests; check carefully against GUC spoofing via `set_config` — safer option: update `listings` inside `accept_offer_atomic()` only after checking `session_user` / role or restructuring `accept_offer_atomic` with a dedicated internal helper / role).
3. **[MEDIUM — LIVE-03 / DB-05 residual] Add resource ownership checks to `log_actor_audit_event()` user-tier actions:**
   - Verify `is_listing_owner(p_resource_id)` for `listing.*` actions, access-request ownership/listing ownership for `access_request.*`, buyer/party ownership for `nda.accepted` and `offer.countered`.
4. **[LOW — Advisor Hygiene] Tighten `handle_new_user()` `EXECUTE` grants & add explicit `TO authenticated` / `(select auth.uid())`:**
   - `REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;`
   - Optionally migrate helper functions out of `public` (or leave strictly audited) and optimize RLS initplans.

---

## 8. Post-Test Cleanup Verification

```json
{
  "auth_users": 0,
  "profiles": 0,
  "user_roles": 0,
  "listings": 0,
  "offers": 0,
  "deals": 0,
  "listing_reports": 0,
  "audit_logs": 0,
  "webhook_events": 0
}
```

**Status:** Phase 19 complete. Stopping as instructed — awaiting approval before creating migration `0006` or making any schema/code changes.
