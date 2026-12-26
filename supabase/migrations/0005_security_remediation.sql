-- ============================================================================
-- BUSINESS-MARKETPLACE — Migration 0005: Phase 15.2 Security Remediation
-- Fixes:
--   [CRITICAL] DB-01: Lock data_room_documents immutable & scan_status fields
--   [CRITICAL] DB-02: Lock access_requests immutable fields & reviewed_by
--   [HIGH]     DB-03: Add offers.created_by; block counteroffer self-acceptance
--   [HIGH]     DB-04: Revoke listing_reports.admin_notes & assigned_to from clients
--   [HIGH]     DB-05: Strict allowlist + role check inside log_actor_audit_event()
--   [HIGH]     DB-06: Pin SET search_path = public on all helper/trigger functions
--
-- Non-destructive: Never drops tables or removes existing data.
-- Do NOT apply directly to Production without Staging verification first.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- DB-06: Pin search_path on shared helper functions
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.current_aal_level()
returns text
language sql
stable
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1');
$$;

create or replace function public.is_service_role()
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(current_setting('role', true), '') = 'service_role';
$$;

create or replace function public.deny_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Table % is append-only; % is not permitted', tg_table_name, tg_op;
end;
$$;

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_service_role() and not public.is_admin_mfa() then
    if new.status <> old.status or new.buyer_verified <> old.buyer_verified then
      raise exception 'Unauthorized update to protected profile fields';
    end if;
  end if;
  return new;
end;
$$;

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
       ) then
      raise exception 'Invalid listing status transition';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.protect_deal_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_service_role() and not public.is_admin_mfa() then
    if new.listing_id <> old.listing_id
       or new.accepted_offer_id <> old.accepted_offer_id
       or new.buyer_id <> old.buyer_id
       or new.seller_id <> old.seller_id
       or new.agreed_price_minor <> old.agreed_price_minor
       or new.currency_code <> old.currency_code then
      raise exception 'Deal commercial terms are immutable';
    end if;

    if new.stage <> old.stage
       and not (
         (old.stage = 'loi_signed' and new.stage in ('due_diligence', 'cancelled', 'disputed'))
         or (old.stage = 'due_diligence' and new.stage in ('asset_transfer', 'cancelled', 'disputed'))
         or (old.stage = 'asset_transfer' and new.stage in ('completed', 'disputed'))
       ) then
      raise exception 'Invalid deal stage transition from % to %', old.stage, new.stage;
    end if;
  end if;
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- [CRITICAL] DB-01: Prevent sellers from bypassing ClamAV scan_status or
-- mutating object_key / metadata on data_room_documents
-- ----------------------------------------------------------------------------
create or replace function public.protect_data_room_document_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_service_role() then
    if new.listing_id <> old.listing_id
       or new.uploaded_by <> old.uploaded_by
       or new.object_key <> old.object_key
       or new.original_filename <> old.original_filename
       or new.doc_category <> old.doc_category
       or new.mime_type <> old.mime_type
       or new.size_bytes <> old.size_bytes
       or new.sha256_checksum is distinct from old.sha256_checksum
       or new.scan_status <> old.scan_status
       or new.scanned_at is distinct from old.scanned_at
       or new.created_at <> old.created_at then
      raise exception 'Document scan_status, object_key, and file metadata are managed by the platform only';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_data_room_document_fields on public.data_room_documents;
create trigger trg_protect_data_room_document_fields
  before update on public.data_room_documents
  for each row execute function public.protect_data_room_document_fields();

-- Enforce column-level protection on INSERT too: only quarantine/pending_upload
drop policy if exists "data_room_docs_owner_insert" on public.data_room_documents;
create policy "data_room_docs_owner_insert" on public.data_room_documents
  for insert with check (
    uploaded_by = auth.uid()
    and public.is_listing_owner(listing_id)
    and scan_status in ('pending_upload', 'quarantined')
    and scanned_at is null
    and object_key like ('quarantine/' || listing_id::text || '/%')
  );

-- ----------------------------------------------------------------------------
-- [CRITICAL] DB-02: Prevent tampering with access_requests immutable fields
-- and prevent spoofing reviewed_by
-- ----------------------------------------------------------------------------
create or replace function public.protect_access_request_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_service_role() then
    if new.listing_id <> old.listing_id
       or new.buyer_id <> old.buyer_id
       or new.message is distinct from old.message
       or new.created_at <> old.created_at then
      raise exception 'Access request listing_id, buyer_id, and message are immutable';
    end if;

    if new.status <> old.status or new.reviewed_by is distinct from old.reviewed_by then
      if new.reviewed_by is distinct from auth.uid() then
        raise exception 'reviewed_by must match the authenticated reviewer';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_access_request_fields on public.access_requests;
create trigger trg_protect_access_request_fields
  before update on public.access_requests
  for each row execute function public.protect_access_request_fields();

-- ----------------------------------------------------------------------------
-- [HIGH] DB-03: Track offers.created_by and block counteroffer self-acceptance
-- ----------------------------------------------------------------------------
alter table public.offers
  add column if not exists created_by uuid references public.profiles(id) on delete restrict;

-- Non-destructive backfill for any pre-existing rows before setting NOT NULL
update public.offers
set created_by = case
  when status = 'countered' then seller_id
  else buyer_id
end
where created_by is null;

alter table public.offers
  alter column created_by set not null;

create or replace function public.protect_offer_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_service_role() then
    if new.listing_id <> old.listing_id
       or new.buyer_id <> old.buyer_id
       or new.seller_id <> old.seller_id
       or new.created_by <> old.created_by
       or new.parent_offer_id is distinct from old.parent_offer_id
       or new.amount_minor <> old.amount_minor
       or new.currency_code <> old.currency_code
       or new.structure <> old.structure
       or new.terms_summary <> old.terms_summary then
      raise exception 'Offer commercial terms and creator are immutable once submitted; create a counteroffer instead';
    end if;
  end if;
  return new;
end;
$$;

drop policy if exists "offers_buyer_insert_mfa" on public.offers;
create policy "offers_buyer_insert_mfa" on public.offers
  for insert with check (
    public.current_aal_level() = 'aal2'
    and buyer_id = auth.uid()
    and created_by = auth.uid()
    and buyer_id <> seller_id
    and status = 'submitted'
    and parent_offer_id is null
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.seller_id = seller_id
        and l.currency_code = currency_code
        and l.status = 'published'
        and l.deleted_at is null
    )
  );

drop policy if exists "offers_party_counter_insert_mfa" on public.offers;
create policy "offers_party_counter_insert_mfa" on public.offers
  for insert with check (
    public.current_aal_level() = 'aal2'
    and status = 'countered'
    and created_by = auth.uid()
    and parent_offer_id is not null
    and (buyer_id = auth.uid() or seller_id = auth.uid())
    and exists (
      select 1 from public.offers p
      where p.id = parent_offer_id
        and p.listing_id = listing_id
        and p.buyer_id = buyer_id
        and p.seller_id = seller_id
        and p.currency_code = currency_code
        and p.status in ('submitted', 'countered')
    )
  );

create or replace function public.accept_offer_atomic(p_offer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer public.offers%rowtype;
  v_deal_id uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if public.current_aal_level() <> 'aal2' then
    raise exception 'Step-up MFA (AAL2) is required to accept an offer';
  end if;

  select * into v_offer
  from public.offers
  where id = p_offer_id
  for update;

  if not found then
    raise exception 'Offer not found';
  end if;

  if v_offer.status not in ('submitted', 'countered') then
    raise exception 'Offer is no longer actionable (status: %)', v_offer.status;
  end if;

  if v_offer.buyer_id <> v_uid and v_offer.seller_id <> v_uid then
    raise exception 'Unauthorized party';
  end if;

  -- STRICT FIX DB-03: Never allow the offer/counteroffer creator to self-accept
  if v_offer.created_by = v_uid then
    raise exception 'You cannot accept your own offer or counteroffer';
  end if;

  if v_offer.status = 'submitted' and v_offer.seller_id <> v_uid then
    raise exception 'Only the listing seller can accept a submitted offer';
  end if;

  if v_offer.expires_at is not null and v_offer.expires_at < now() then
    update public.offers set status = 'expired' where id = p_offer_id;
    raise exception 'Offer has expired';
  end if;

  update public.offers
  set status = 'accepted'
  where id = p_offer_id;

  insert into public.deals (
    listing_id,
    accepted_offer_id,
    buyer_id,
    seller_id,
    agreed_price_minor,
    currency_code,
    stage
  ) values (
    v_offer.listing_id,
    v_offer.id,
    v_offer.buyer_id,
    v_offer.seller_id,
    v_offer.amount_minor,
    v_offer.currency_code,
    'loi_signed'
  ) returning id into v_deal_id;

  update public.listings
  set status = 'under_offer'
  where id = v_offer.listing_id
    and status = 'published';

  insert into public.audit_logs (
    actor_id,
    actor_role,
    action,
    resource_type,
    resource_id,
    metadata
  ) values (
    v_uid,
    case when v_offer.seller_id = v_uid then 'seller' else 'buyer' end,
    'offer.accepted',
    'offers',
    v_offer.id,
    jsonb_build_object(
      'deal_id', v_deal_id,
      'listing_id', v_offer.listing_id,
      'amount_minor', v_offer.amount_minor,
      'currency_code', v_offer.currency_code
    )
  );

  return v_deal_id;
end;
$$;

revoke all on function public.accept_offer_atomic(uuid) from public, anon;
grant execute on function public.accept_offer_atomic(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- [HIGH] DB-04: Protect listing_reports.admin_notes & assigned_to from reporters
-- Base table SELECT is restricted strictly to MFA-verified moderators/admins.
-- Reporters can ONLY read non-sensitive fields via reporter_safe_reports view.
-- ----------------------------------------------------------------------------
revoke select (admin_notes, assigned_to) on public.listing_reports from anon;

drop policy if exists "listing_reports_read_own_or_mod" on public.listing_reports;
create policy "listing_reports_mod_read_only" on public.listing_reports
  for select using (public.is_mod_or_admin_mfa());

create or replace view public.reporter_safe_reports
with (security_invoker = false) as
select id, listing_id, reported_user_id, reason, status, resolution_note, created_at, resolved_at
from public.listing_reports
where reporter_id = auth.uid() or public.is_mod_or_admin_mfa();

revoke all on public.reporter_safe_reports from public, anon;
grant select on public.reporter_safe_reports to authenticated;

-- ----------------------------------------------------------------------------
-- [HIGH] DB-05: Strict allowlist + role verification on log_actor_audit_event()
-- Prevents authenticated users from forging admin/mod/offer.accepted events.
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
  v_uid uuid := auth.uid();
  v_role text := 'authenticated';
  v_meta jsonb := coalesce(p_metadata, '{}'::jsonb);
begin
  if v_uid is null then
    raise exception 'Authentication required';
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
    'listing.status_archived',
    'access_request.approved',
    'access_request.rejected',
    'access_request.revoked',
    'nda.accepted',
    'offer.countered'
  ) then
    v_role := 'user';
  elsif p_action in (
    'moderation.listing_published',
    'moderation.listing_changes_requested',
    'moderation.listing_rejected',
    'moderation.listing_paused',
    'verification.verified',
    'verification.rejected',
    'verification.in_review',
    'verification.revoked',
    'report.investigating',
    'report.resolved',
    'report.dismissed'
  ) then
    if not public.is_mod_or_admin_mfa() then
      raise exception 'Moderator or Admin MFA AAL2 required for audit action %', p_action;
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
