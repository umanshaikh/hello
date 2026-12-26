-- ============================================================================
-- BUSINESS-MARKETPLACE — Migration 0006: Security & Advisor Remediation
-- Basis: Phase 19 Live Supabase RLS Validation (hackathon / ffqqndqnkrufoczfihyo)
--
-- Fixes:
--   [HIGH]   LIVE-01: Revoke table-level grants on revenue_connections and
--                     grant SELECT only on non-secret columns (locks secret_ref).
--                     Tighten table/view grants on listing_reports and all views
--                     to strict least privilege (no anon/unused write grants).
--   [HIGH]   LIVE-02: Fix accept_offer_atomic() -> listings 'under_offer' transition
--                     failing under protect_listing_fields() SECURITY DEFINER context,
--                     using a relational deals+offers invariant (no spoofable GUCs).
--   [MEDIUM] LIVE-03: Add resource-level ownership & existence checks inside
--                     log_actor_audit_event() (closes DB-05 residual).
--   [LOW]    FUNC-01: Revoke direct EXECUTE on trigger function handle_new_user()
--                     from PUBLIC, anon, and authenticated.
--   [PERF]   SAFE-01: Split overlapping FOR ALL policies on listing_attributes,
--                     listing_private_details, verification_badges, and
--                     subscription_plans; add targeted indexes for hot foreign keys.
--
-- Explicitly deferred (with rationale in docs/phase-20-security-remediation-report.md):
--   - public.public_profiles & public.reporter_safe_reports remain security_invoker=false
--     (intentional narrow projections over locked base tables; extra write grants revoked).
--   - pg_trgm relocation out of public (operator/index dependency risk > hygiene gain).
--   - unused_index warnings (database currently has 0 rows).
--   - Remaining auth_rls_initplan rewrites on untouched policies (low security impact).
--
-- Safety: Strictly additive & non-destructive. Does NOT drop tables/indexes/data,
--         does NOT modify migrations 0001–0005, and does NOT disable RLS.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- FIX 1 (LIVE-01): Least-privilege table & column grants
-- Root cause: PostgreSQL ignores column-level REVOKE when table-level privilege
-- remains granted via Supabase default privileges.
-- ----------------------------------------------------------------------------

-- 1a. revenue_connections: clients may NEVER read secret_ref or mutate rows directly
revoke all privileges on table public.revenue_connections from public, anon, authenticated;
grant select (
  id,
  listing_id,
  provider,
  external_account_id,
  scope_verified,
  status,
  last_synced_at,
  last_error_code,
  created_at,
  updated_at
) on table public.revenue_connections to authenticated;

-- 1b. listing_reports: anon has ZERO access; authenticated may only INSERT own report
--     and (when MFA mod/admin per RLS) SELECT/UPDATE moderation workflow columns.
--     No DELETE, TRUNCATE, REFERENCES, or TRIGGER privileges for client roles.
revoke all privileges on table public.listing_reports from public, anon, authenticated;
grant insert (
  listing_id,
  reported_user_id,
  reporter_id,
  reason,
  details
) on table public.listing_reports to authenticated;
grant select (
  id,
  listing_id,
  reported_user_id,
  reporter_id,
  reason,
  details,
  status,
  assigned_to,
  admin_notes,
  resolution_note,
  created_at,
  resolved_at,
  updated_at
) on table public.listing_reports to authenticated;
grant update (
  status,
  assigned_to,
  admin_notes,
  resolution_note,
  resolved_at
) on table public.listing_reports to authenticated;

-- 1c. Read-only views: strip unnecessary write/DDL privileges from client roles
revoke all privileges on table public.public_profiles from public, anon, authenticated;
grant select on table public.public_profiles to anon, authenticated;

revoke all privileges on table public.reporter_safe_reports from public, anon, authenticated;
grant select on table public.reporter_safe_reports to authenticated;

revoke all privileges on table public.safe_revenue_connections from public, anon, authenticated;
grant select on table public.safe_revenue_connections to authenticated;

-- Keep reporter_safe_reports view filter using scalar subselect initplan
create or replace view public.reporter_safe_reports
with (security_invoker = false) as
select
  id,
  listing_id,
  reported_user_id,
  reason,
  status,
  resolution_note,
  created_at,
  resolved_at
from public.listing_reports
where reporter_id = (select auth.uid())
   or public.is_mod_or_admin_mfa();

revoke all privileges on table public.reporter_safe_reports from public, anon, authenticated;
grant select on table public.reporter_safe_reports to authenticated;

-- ----------------------------------------------------------------------------
-- FIX 2 (LIVE-02): Relational authorization for published -> under_offer
-- Root cause: Inside SECURITY DEFINER accept_offer_atomic(), current_setting('role', true)
-- remains 'authenticated', causing protect_listing_fields() to reject the transition.
-- Fix: Allow published -> under_offer ONLY when an AAL2 party has a verified
--      accepted offer + loi_signed deal row for the exact listing.
--      No spoofable session GUC or trigger bypass is introduced.
-- ----------------------------------------------------------------------------
create or replace function public.protect_listing_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_service_role() and not public.is_mod_or_admin_mfa() then
    if new.seller_id <> old.seller_id then
      raise exception 'Cannot change listing ownership';
    end if;
    if new.verification_tier <> old.verification_tier
       or new.last_verified_at is distinct from old.last_verified_at then
      raise exception 'Verification fields are managed by the platform only';
    end if;
    if new.is_featured <> old.is_featured then
      raise exception 'Featured flag is managed by administrators only';
    end if;
    if new.profile_views <> old.profile_views then
      raise exception 'View count is managed by the platform only';
    end if;
    if new.status <> old.status
       and not (
         (old.status in ('draft', 'changes_requested') and new.status = 'pending_review')
         or (old.status = 'published' and new.status = 'paused')
         or (old.status = 'paused' and new.status = 'pending_review')
         or (old.status in ('draft', 'paused') and new.status = 'archived')
         or (
           old.status = 'published'
           and new.status = 'under_offer'
           and public.current_aal_level() = 'aal2'
           and exists (
             select 1
             from public.deals d
             join public.offers o on o.id = d.accepted_offer_id
             where d.listing_id = new.id
               and d.stage = 'loi_signed'
               and o.status = 'accepted'
               and (
                 d.buyer_id = (select auth.uid())
                 or d.seller_id = (select auth.uid())
               )
           )
         )
       ) then
      raise exception 'Invalid listing status transition';
    end if;
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- FIX 3 (LIVE-03 / DB-05 residual): Resource-level authorization in
-- log_actor_audit_event().
-- ----------------------------------------------------------------------------
create or replace function public.log_actor_audit_event(
  p_action text,
  p_resource_type text,
  p_resource_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role text := 'authenticated';
  v_meta jsonb := coalesce(p_metadata, '{}'::jsonb);
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_resource_id is null then
    raise exception 'A valid resource identifier is required';
  end if;

  if pg_column_size(v_meta) > 4096 then
    raise exception 'Audit metadata exceeds maximum allowed size (4 KB)';
  end if;

  if p_action in (
    'listing.draft_created',
    'listing.updated',
    'listing.submitted_for_review',
    'listing.status_pending_review',
    'listing.status_paused',
    'listing.status_archived'
  ) then
    if p_resource_type <> 'listings' or not public.is_listing_owner(p_resource_id) then
      raise exception 'Unauthorized audit resource for action %', p_action;
    end if;
    v_role := 'user';

  elsif p_action in (
    'access_request.approved',
    'access_request.rejected',
    'access_request.revoked'
  ) then
    if p_resource_type <> 'access_requests'
       or not exists (
         select 1
         from public.access_requests ar
         where ar.id = p_resource_id
           and public.is_listing_owner(ar.listing_id)
       ) then
      raise exception 'Unauthorized audit resource for action %', p_action;
    end if;
    v_role := 'user';

  elsif p_action = 'nda.accepted' then
    if p_resource_type <> 'listings'
       or not exists (
         select 1
         from public.nda_acceptances na
         where na.listing_id = p_resource_id
           and na.buyer_id = v_uid
       ) then
      raise exception 'Unauthorized audit resource for action %', p_action;
    end if;
    v_role := 'user';

  elsif p_action = 'offer.countered' then
    if p_resource_type <> 'offers'
       or not exists (
         select 1
         from public.offers o
         where o.id = p_resource_id
           and (o.buyer_id = v_uid or o.seller_id = v_uid)
           and exists (
             select 1
             from public.offers c
             where c.parent_offer_id = o.id
               and c.created_by = v_uid
               and c.status = 'countered'
           )
       ) then
      raise exception 'Unauthorized audit resource for action %', p_action;
    end if;
    v_role := 'user';

  elsif p_action in (
    'moderation.listing_published',
    'moderation.listing_changes_requested',
    'moderation.listing_rejected',
    'moderation.listing_paused'
  ) then
    if not public.is_mod_or_admin_mfa() then
      raise exception 'Moderator or Admin MFA AAL2 required for audit action %', p_action;
    end if;
    if p_resource_type <> 'listings'
       or not exists (select 1 from public.listings l where l.id = p_resource_id) then
      raise exception 'Invalid listing resource for audit action %', p_action;
    end if;
    v_role := case when public.is_admin_mfa() then 'admin' else 'moderator' end;

  elsif p_action in (
    'verification.verified',
    'verification.rejected',
    'verification.in_review',
    'verification.revoked'
  ) then
    if not public.is_mod_or_admin_mfa() then
      raise exception 'Moderator or Admin MFA AAL2 required for audit action %', p_action;
    end if;
    if p_resource_type <> 'business_verifications'
       or not exists (select 1 from public.business_verifications bv where bv.id = p_resource_id) then
      raise exception 'Invalid verification resource for audit action %', p_action;
    end if;
    v_role := case when public.is_admin_mfa() then 'admin' else 'moderator' end;

  elsif p_action in (
    'report.investigating',
    'report.resolved',
    'report.dismissed'
  ) then
    if not public.is_mod_or_admin_mfa() then
      raise exception 'Moderator or Admin MFA AAL2 required for audit action %', p_action;
    end if;
    if p_resource_type <> 'listing_reports'
       or not exists (select 1 from public.listing_reports lr where lr.id = p_resource_id) then
      raise exception 'Invalid report resource for audit action %', p_action;
    end if;
    v_role := case when public.is_admin_mfa() then 'admin' else 'moderator' end;

  elsif p_action in (
    'admin.user_status_active',
    'admin.user_status_restricted',
    'admin.user_status_suspended'
  ) then
    if not public.is_admin_mfa() then
      raise exception 'Admin MFA AAL2 required for audit action %', p_action;
    end if;
    if p_resource_type <> 'profiles'
       or not exists (select 1 from public.profiles p where p.id = p_resource_id) then
      raise exception 'Invalid profile resource for audit action %', p_action;
    end if;
    v_role := 'admin';

  else
    raise exception 'Disallowed audit action: %', p_action;
  end if;

  insert into public.audit_logs (
    actor_id,
    actor_role,
    action,
    resource_type,
    resource_id,
    metadata
  ) values (
    v_uid,
    v_role,
    p_action,
    left(p_resource_type, 80),
    p_resource_id,
    v_meta
  );
end;
$$;

revoke all on function public.log_actor_audit_event(text, text, uuid, jsonb) from public, anon;
grant execute on function public.log_actor_audit_event(text, text, uuid, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- FIX 4 (FUNC-01): Revoke unnecessary EXECUTE on trigger-only SECURITY DEFINER
-- function handle_new_user(). Keep accept_offer_atomic() and
-- log_actor_audit_event() restricted to authenticated. Keep RLS helper functions
-- executable where referenced by existing policies to prevent 42501 RLS errors.
-- ----------------------------------------------------------------------------
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Explicit reaffirmation of RPC grants
revoke all on function public.accept_offer_atomic(uuid) from public, anon;
grant execute on function public.accept_offer_atomic(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- FIX 6 (SAFE-01): Safe performance improvements
--   6a. Split overlapping FOR ALL policies on 4 tables so SELECT uses a single
--       permissive policy (clears multiple_permissive_policies without changing
--       any authorization semantics).
--   6b. Add covering indexes for high-value foreign keys.
-- ----------------------------------------------------------------------------

-- 6a. listing_attributes
drop policy if exists "listing_attributes_owner_write" on public.listing_attributes;
create policy "listing_attributes_owner_insert" on public.listing_attributes
  for insert to authenticated
  with check (public.is_listing_owner(listing_id));
create policy "listing_attributes_owner_update" on public.listing_attributes
  for update to authenticated
  using (public.is_listing_owner(listing_id))
  with check (public.is_listing_owner(listing_id));
create policy "listing_attributes_owner_delete" on public.listing_attributes
  for delete to authenticated
  using (public.is_listing_owner(listing_id));

-- 6a. listing_private_details
drop policy if exists "listing_private_owner_write" on public.listing_private_details;
create policy "listing_private_owner_insert" on public.listing_private_details
  for insert to authenticated
  with check (public.is_listing_owner(listing_id));
create policy "listing_private_owner_update" on public.listing_private_details
  for update to authenticated
  using (public.is_listing_owner(listing_id))
  with check (public.is_listing_owner(listing_id));
create policy "listing_private_owner_delete" on public.listing_private_details
  for delete to authenticated
  using (public.is_listing_owner(listing_id));

-- 6a. verification_badges
drop policy if exists "verification_badges_mod_write" on public.verification_badges;
create policy "verification_badges_mod_insert" on public.verification_badges
  for insert to authenticated
  with check (public.is_mod_or_admin_mfa());
create policy "verification_badges_mod_update" on public.verification_badges
  for update to authenticated
  using (public.is_mod_or_admin_mfa())
  with check (public.is_mod_or_admin_mfa());
create policy "verification_badges_mod_delete" on public.verification_badges
  for delete to authenticated
  using (public.is_mod_or_admin_mfa());

-- 6a. subscription_plans
drop policy if exists "subscription_plans_admin_write" on public.subscription_plans;
create policy "subscription_plans_admin_insert" on public.subscription_plans
  for insert to authenticated
  with check (public.is_admin_mfa());
create policy "subscription_plans_admin_update" on public.subscription_plans
  for update to authenticated
  using (public.is_admin_mfa())
  with check (public.is_admin_mfa());
create policy "subscription_plans_admin_delete" on public.subscription_plans
  for delete to authenticated
  using (public.is_admin_mfa());

-- 6b. Targeted covering indexes for high-value foreign keys
create index if not exists idx_ai_valuations_requested_by on public.ai_valuations (requested_by);
create index if not exists idx_billing_transactions_user_id on public.billing_transactions (user_id);
create index if not exists idx_business_verifications_requested_by on public.business_verifications (requested_by);
create index if not exists idx_commission_records_seller_id on public.commission_records (seller_id);
create index if not exists idx_deals_listing_id on public.deals (listing_id);
create index if not exists idx_document_access_logs_actor_id on public.document_access_logs (actor_id);
create index if not exists idx_featured_placements_listing_id on public.featured_placements (listing_id);
create index if not exists idx_listing_reports_listing_id on public.listing_reports (listing_id);
create index if not exists idx_listing_reports_reporter_id on public.listing_reports (reporter_id);
create index if not exists idx_messages_sender_id on public.messages (sender_id);
create index if not exists idx_nda_acceptances_buyer_id on public.nda_acceptances (buyer_id);
create index if not exists idx_offers_created_by on public.offers (created_by);
create index if not exists idx_offers_parent_offer_id on public.offers (parent_offer_id);
create index if not exists idx_saved_listings_listing_id on public.saved_listings (listing_id);
create index if not exists idx_recently_viewed_listing_id on public.recently_viewed_listings (listing_id);
