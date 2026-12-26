# Supabase Database Migrations

Version-controlled SQL migrations for **BUSINESS-MARKETPLACE**.

## Migration Files
1. `migrations/0001_initial_schema.sql` — Creates all 20 core tables, UUID PKs, FKs, constraints, minor-unit money columns, UTC timestamps, `updated_at` triggers, full-text search vector, and performance indexes.
2. `migrations/0002_rls_and_security.sql` — Enables **Row Level Security (RLS)** on every table, defines `SECURITY DEFINER` role/NDA/MFA-`aal2` helper functions, adds anti-tampering triggers (ownership, verification tier, featured flag, append-only audit/NDA logs), revokes direct reads on `revenue_connections.secret_ref`, and creates safe public views.
3. `migrations/0003_buyer_features_and_security_fixes.sql` — Adds `saved_listings` and `recently_viewed_listings` with strict own-row RLS, fixes seller-spoofing check on `conversations` insert and listing check on `nda_acceptances`, adds `protect_offer_fields` & `protect_deal_fields` immutability triggers, MFA-`aal2` offer insert/counteroffer RLS policies, and `accept_offer_atomic()` / `log_actor_audit_event()` RPCs.
4. `migrations/0004_admin_trust_ai_monetization_dealroom.sql` — Adds 9 tables (`listing_reports`, `verification_badges`, `ai_valuations` with `is_estimate_only = true` CHECK, `subscription_plans`, `featured_placements`, `billing_transactions`, `commission_records`, `deal_milestones`, `document_access_logs`), strict RLS, safe `reporter_safe_reports` view, and immutable `document_access_logs` trigger.
5. `migrations/0005_security_remediation.sql` — Phase 15.2 remediation fixing **DB-01** (`protect_data_room_document_fields` locks `scan_status`/`object_key`/metadata), **DB-02** (`protect_access_request_fields` locks `listing_id`/`buyer_id`/`message` & pins `reviewed_by`), **DB-03** (`offers.created_by` blocks counteroffer self-acceptance), **DB-04** (base-table `listing_reports` restricted to MFA-verified mods/admins; safe view for reporters), **DB-05** (strict action allowlist & role checks in `log_actor_audit_event()`), and **DB-06** (`SET search_path = public` pinned on all helper/trigger functions).

## How to Apply Safely (When Ready)

> **Never** run migrations directly against Production without testing in Staging first.

1. Create separate **Staging** and **Production** projects on Supabase (use **Supabase Pro with PITR** for Production).
2. Install the Supabase CLI (optional): `npm install -D supabase` or use the Supabase SQL Editor.
3. Link to **Staging** first:
   ```bash
   npx supabase link --project-ref <YOUR_STAGING_PROJECT_REF>
   npx supabase db push
   ```
4. Verify in Staging that:
   - All 20 tables exist and RLS is **enabled** on every table.
   - `anon` users can only read `published` rows of `listings` and cannot read `listing_private_details`, `data_room_documents`, `audit_logs`, or `webhook_events`.
   - `user_roles` cannot be inserted or modified by a normal authenticated user.
5. Copy `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` into `apps/web/.env.local` (never commit this file).
6. Promote to **Production** only after Staging checks and negative RLS tests pass.
