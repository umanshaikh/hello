-- ============================================================================
-- BUSINESS-MARKETPLACE — Migration 0002: Row Level Security (RLS) & Guardrails
-- Default-deny posture on EVERY table in public schema.
-- Admin access requires role = 'admin' AND MFA assurance level 'aal2'.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper Functions (SECURITY DEFINER with pinned search_path)
-- ----------------------------------------------------------------------------
create or replace function public.current_aal_level()
returns text
language sql
stable
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1');
$$;

create or replace function public.has_role(p_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = auth.uid()
      and ur.role = p_role
  );
$$;

create or replace function public.is_admin_mfa()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role('admin') and public.current_aal_level() = 'aal2';
$$;

create or replace function public.is_mod_or_admin_mfa()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (public.has_role('admin') or public.has_role('moderator'))
    and public.current_aal_level() = 'aal2';
$$;

create or replace function public.is_listing_owner(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.listings l
    where l.id = p_listing_id
      and l.seller_id = auth.uid()
      and l.deleted_at is null
  );
$$;

create or replace function public.has_approved_nda_access(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.access_requests ar
    join public.listings l on l.id = ar.listing_id
    where ar.listing_id = p_listing_id
      and ar.buyer_id = auth.uid()
      and ar.status = 'approved'
      and (ar.expires_at is null or ar.expires_at > now())
      and (
        l.nda_required = false
        or exists (
          select 1
          from public.nda_acceptances na
          where na.listing_id = p_listing_id
            and na.buyer_id = auth.uid()
        )
      )
  );
$$;

-- ----------------------------------------------------------------------------
-- Guardrail Triggers (Prevent privilege escalation & unauthorized tampering)
-- ----------------------------------------------------------------------------
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
as $$
begin
  -- Only service_role or MFA-verified admin may alter account status / verification
  if current_setting('role', true) <> 'service_role' and not public.is_admin_mfa() then
    if new.status <> old.status or new.buyer_verified <> old.buyer_verified then
      raise exception 'Unauthorized update to protected profile fields';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

create or replace function public.protect_listing_fields()
returns trigger
language plpgsql
as $$
begin
  if current_setting('role', true) <> 'service_role' and not public.is_mod_or_admin_mfa() then
    -- Prevent ownership transfer, verification spoofing, featured spoofing, and self-publishing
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

create trigger trg_protect_listing_fields
  before update on public.listings
  for each row execute function public.protect_listing_fields();

-- Enforce append-only on audit_logs & nda_acceptances
create or replace function public.deny_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Table % is append-only; % is not permitted', tg_table_name, tg_op;
end;
$$;

create trigger trg_audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.deny_mutation();

create trigger trg_nda_acceptances_immutable
  before update or delete on public.nda_acceptances
  for each row execute function public.deny_mutation();

-- ----------------------------------------------------------------------------
-- Enable RLS on ALL 20 tables
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.listings enable row level security;
alter table public.listing_private_details enable row level security;
alter table public.listing_attributes enable row level security;
alter table public.business_metrics enable row level security;
alter table public.revenue_connections enable row level security;
alter table public.revenue_snapshots enable row level security;
alter table public.business_verifications enable row level security;
alter table public.data_room_documents enable row level security;
alter table public.access_requests enable row level security;
alter table public.nda_acceptances enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.offers enable row level security;
alter table public.deals enable row level security;
alter table public.subscriptions enable row level security;
alter table public.notifications enable row level security;
alter table public.webhook_events enable row level security;
alter table public.audit_logs enable row level security;

-- ----------------------------------------------------------------------------
-- Safe Views (explicit non-secret columns)
-- ----------------------------------------------------------------------------
create or replace view public.public_profiles
with (security_invoker = false) as
select id, display_name, avatar_key, bio, country_code, buyer_verified, created_at
from public.profiles
where status = 'active';

create or replace view public.safe_revenue_connections
with (security_invoker = true) as
select id, listing_id, provider, external_account_id, scope_verified, status, last_synced_at, last_error_code, created_at, updated_at
from public.revenue_connections;

grant select on public.public_profiles to anon, authenticated;
grant select on public.safe_revenue_connections to authenticated;

-- Revoke direct client reads on secret_ref column
revoke select (secret_ref) on public.revenue_connections from anon, authenticated;

-- ----------------------------------------------------------------------------
-- Policies: 1. profiles & 2. user_roles
-- ----------------------------------------------------------------------------
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin_mfa());

create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

create policy "user_roles_select_own_or_admin" on public.user_roles
  for select using (user_id = auth.uid() or public.is_admin_mfa());

-- Writes to user_roles are strictly server-side (service_role)

-- ----------------------------------------------------------------------------
-- Policies: 3. listings, 4. listing_private_details, 5. listing_attributes
-- ----------------------------------------------------------------------------
create policy "listings_public_read_published" on public.listings
  for select using (
    (status = 'published' and deleted_at is null)
    or seller_id = auth.uid()
    or public.is_mod_or_admin_mfa()
  );

create policy "listings_seller_insert" on public.listings
  for insert with check (
    seller_id = auth.uid()
    and public.has_role('seller')
    and status = 'draft'
    and verification_tier = 'unverified'
    and is_featured = false
  );

create policy "listings_seller_update" on public.listings
  for update using (seller_id = auth.uid() or public.is_mod_or_admin_mfa())
  with check (seller_id = auth.uid() or public.is_mod_or_admin_mfa());

create policy "listings_seller_delete_draft" on public.listings
  for delete using (seller_id = auth.uid() and status = 'draft');

create policy "listing_private_read_authorized" on public.listing_private_details
  for select using (
    public.is_listing_owner(listing_id)
    or public.has_approved_nda_access(listing_id)
    or public.is_mod_or_admin_mfa()
  );

create policy "listing_private_owner_write" on public.listing_private_details
  for all using (public.is_listing_owner(listing_id))
  with check (public.is_listing_owner(listing_id));

create policy "listing_attributes_read" on public.listing_attributes
  for select using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id
        and ((l.status = 'published' and l.deleted_at is null) or l.seller_id = auth.uid())
    )
    or public.is_mod_or_admin_mfa()
  );

create policy "listing_attributes_owner_write" on public.listing_attributes
  for all using (public.is_listing_owner(listing_id))
  with check (public.is_listing_owner(listing_id));

-- ----------------------------------------------------------------------------
-- Policies: 6. business_metrics, 7. revenue_connections, 8. revenue_snapshots, 9. business_verifications
-- ----------------------------------------------------------------------------
create policy "business_metrics_read" on public.business_metrics
  for select using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id
        and ((l.status = 'published' and l.deleted_at is null) or l.seller_id = auth.uid())
    )
    or public.has_approved_nda_access(listing_id)
    or public.is_mod_or_admin_mfa()
  );

create policy "business_metrics_owner_insert_self_reported" on public.business_metrics
  for insert with check (
    public.is_listing_owner(listing_id) and source_tier = 'self_reported'
  );

create policy "revenue_connections_owner_select" on public.revenue_connections
  for select using (public.is_listing_owner(listing_id) or public.is_admin_mfa());

-- revenue_connections writes happen via server BFF with MFA AAL2 + encrypted secret_ref

create policy "revenue_snapshots_read" on public.revenue_snapshots
  for select using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id
        and ((l.status = 'published' and l.deleted_at is null) or l.seller_id = auth.uid())
    )
    or public.has_approved_nda_access(listing_id)
    or public.is_mod_or_admin_mfa()
  );

create policy "business_verifications_read" on public.business_verifications
  for select using (
    public.is_listing_owner(listing_id) or public.is_mod_or_admin_mfa()
  );

create policy "business_verifications_owner_request" on public.business_verifications
  for insert with check (
    requested_by = auth.uid()
    and public.is_listing_owner(listing_id)
    and status = 'pending'
  );

-- ----------------------------------------------------------------------------
-- Policies: 10. data_room_documents, 11. access_requests, 12. nda_acceptances
-- ----------------------------------------------------------------------------
create policy "data_room_docs_read" on public.data_room_documents
  for select using (
    (public.is_listing_owner(listing_id) and deleted_at is null)
    or (
      deleted_at is null
      and scan_status = 'clean'
      and access_level = 'approved_nda'
      and public.has_approved_nda_access(listing_id)
    )
    or public.is_mod_or_admin_mfa()
  );

create policy "data_room_docs_owner_insert" on public.data_room_documents
  for insert with check (
    uploaded_by = auth.uid()
    and public.is_listing_owner(listing_id)
    and scan_status in ('pending_upload', 'quarantined')
  );

create policy "data_room_docs_owner_delete" on public.data_room_documents
  for update using (public.is_listing_owner(listing_id))
  with check (public.is_listing_owner(listing_id));

create policy "access_requests_read" on public.access_requests
  for select using (
    buyer_id = auth.uid()
    or public.is_listing_owner(listing_id)
    or public.is_mod_or_admin_mfa()
  );

create policy "access_requests_buyer_insert" on public.access_requests
  for insert with check (
    buyer_id = auth.uid()
    and status = 'pending'
    and not public.is_listing_owner(listing_id)
  );

create policy "access_requests_owner_review" on public.access_requests
  for update using (public.is_listing_owner(listing_id) or public.is_mod_or_admin_mfa())
  with check (public.is_listing_owner(listing_id) or public.is_mod_or_admin_mfa());

create policy "nda_acceptances_read" on public.nda_acceptances
  for select using (
    buyer_id = auth.uid()
    or public.is_listing_owner(listing_id)
    or public.is_mod_or_admin_mfa()
  );

create policy "nda_acceptances_buyer_insert" on public.nda_acceptances
  for insert with check (buyer_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Policies: 13. conversations & 14. messages
-- ----------------------------------------------------------------------------
create policy "conversations_participants_read" on public.conversations
  for select using (
    buyer_id = auth.uid() or seller_id = auth.uid() or public.is_mod_or_admin_mfa()
  );

create policy "conversations_buyer_insert" on public.conversations
  for insert with check (buyer_id = auth.uid() and buyer_id <> seller_id);

create policy "messages_participants_read" on public.messages
  for select using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.buyer_id = auth.uid() or c.seller_id = auth.uid())
    )
    or public.is_mod_or_admin_mfa()
  );

create policy "messages_participants_insert" on public.messages
  for insert with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and c.status = 'open'
        and (c.buyer_id = auth.uid() or c.seller_id = auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- Policies: 15. offers & 16. deals
-- ----------------------------------------------------------------------------
create policy "offers_parties_read" on public.offers
  for select using (
    buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin_mfa()
  );

-- Offers inserts/state changes must go through server BFF enforcing MFA AAL2
-- and audit logging; disallow direct unverified status tampering.
create policy "deals_parties_read" on public.deals
  for select using (
    buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin_mfa()
  );

-- ----------------------------------------------------------------------------
-- Policies: 17. subscriptions, 18. notifications, 19. webhook_events, 20. audit_logs
-- ----------------------------------------------------------------------------
create policy "subscriptions_own_read" on public.subscriptions
  for select using (user_id = auth.uid() or public.is_admin_mfa());

create policy "notifications_own_read" on public.notifications
  for select using (user_id = auth.uid());

create policy "notifications_own_mark_read" on public.notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- webhook_events: deny all client roles (service_role only)

create policy "audit_logs_admin_read" on public.audit_logs
  for select using (public.is_admin_mfa());
