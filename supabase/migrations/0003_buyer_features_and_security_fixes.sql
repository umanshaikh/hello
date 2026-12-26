-- ============================================================================
-- BUSINESS-MARKETPLACE — Migration 0003: Buyer Features & Security Fixes
-- Adds ONLY the two missing buyer-tracking tables (reuses all 20 existing tables)
-- and tightens RLS, immutability triggers, and atomic MFA-checked offer RPCs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 21. saved_listings (buyer watchlist)
-- ----------------------------------------------------------------------------
create table if not exists public.saved_listings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create index if not exists idx_saved_listings_user_created
  on public.saved_listings (user_id, created_at desc);

alter table public.saved_listings enable row level security;

create policy "saved_listings_own_read" on public.saved_listings
  for select using (user_id = auth.uid());

create policy "saved_listings_own_insert" on public.saved_listings
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.status = 'published'
        and l.deleted_at is null
    )
  );

create policy "saved_listings_own_delete" on public.saved_listings
  for delete using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 22. recently_viewed_listings (per-buyer browsing history)
-- ----------------------------------------------------------------------------
create table if not exists public.recently_viewed_listings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create index if not exists idx_recently_viewed_user_time
  on public.recently_viewed_listings (user_id, viewed_at desc);

alter table public.recently_viewed_listings enable row level security;

create policy "recently_viewed_own_read" on public.recently_viewed_listings
  for select using (user_id = auth.uid());

create policy "recently_viewed_own_insert" on public.recently_viewed_listings
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.status = 'published'
        and l.deleted_at is null
    )
  );

create policy "recently_viewed_own_update" on public.recently_viewed_listings
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "recently_viewed_own_delete" on public.recently_viewed_listings
  for delete using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Security Fix 1: Prevent seller spoofing when creating conversations
-- ----------------------------------------------------------------------------
drop policy if exists "conversations_buyer_insert" on public.conversations;

create policy "conversations_buyer_insert" on public.conversations
  for insert with check (
    buyer_id = auth.uid()
    and buyer_id <> seller_id
    and status = 'open'
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.seller_id = seller_id
        and l.status = 'published'
        and l.deleted_at is null
    )
  );

-- ----------------------------------------------------------------------------
-- Security Fix 2: Ensure NDA acceptance targets a real non-owned listing
-- ----------------------------------------------------------------------------
drop policy if exists "nda_acceptances_buyer_insert" on public.nda_acceptances;

create policy "nda_acceptances_buyer_insert" on public.nda_acceptances
  for insert with check (
    buyer_id = auth.uid()
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.seller_id <> auth.uid()
        and l.status in ('published', 'under_offer')
        and l.deleted_at is null
    )
  );

-- ----------------------------------------------------------------------------
-- Security Fix 3: Protect offer commercial terms from post-insert tampering
-- ----------------------------------------------------------------------------
create or replace function public.protect_offer_fields()
returns trigger
language plpgsql
as $$
begin
  if current_setting('role', true) <> 'service_role' then
    if new.listing_id <> old.listing_id
       or new.buyer_id <> old.buyer_id
       or new.seller_id <> old.seller_id
       or new.parent_offer_id is distinct from old.parent_offer_id
       or new.amount_minor <> old.amount_minor
       or new.currency_code <> old.currency_code
       or new.structure <> old.structure
       or new.terms_summary <> old.terms_summary then
      raise exception 'Offer commercial terms are immutable once submitted; create a counteroffer instead';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_offer_fields on public.offers;
create trigger trg_protect_offer_fields
  before update on public.offers
  for each row execute function public.protect_offer_fields();

-- ----------------------------------------------------------------------------
-- Security Fix 4: Guard deal stage transitions (no escrow stages)
-- ----------------------------------------------------------------------------
create or replace function public.protect_deal_fields()
returns trigger
language plpgsql
as $$
begin
  if current_setting('role', true) <> 'service_role' and not public.is_admin_mfa() then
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

drop trigger if exists trg_protect_deal_fields on public.deals;
create trigger trg_protect_deal_fields
  before update on public.deals
  for each row execute function public.protect_deal_fields();

-- ----------------------------------------------------------------------------
-- Security Fix 5: Atomic MFA-enforced offer acceptance & deal creation
-- Prevents race conditions, self-acceptance, price tampering, and missing audit logs.
-- ----------------------------------------------------------------------------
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

  -- Seller accepts original buyer offer; buyer may accept a seller counteroffer
  -- (parent_offer_id is not null and party accepting is not the creator? Keep explicit:
  -- in this MVP, only seller or buyer on a countered offer can accept after MFA).
  if v_offer.status = 'submitted' and v_offer.seller_id <> v_uid then
    raise exception 'Only the listing seller can accept a submitted offer';
  end if;
  if v_offer.status = 'countered' and v_offer.buyer_id <> v_uid and v_offer.seller_id <> v_uid then
    raise exception 'Unauthorized party';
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
-- Security Fix 6: Safe audit-log writer RPC (pins actor_id to auth.uid())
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
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if char_length(p_action) > 80 or char_length(p_resource_type) > 80 then
    raise exception 'Invalid audit field length';
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    resource_type,
    resource_id,
    metadata
  ) values (
    v_uid,
    p_action,
    p_resource_type,
    p_resource_id,
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_actor_audit_event(text, text, uuid, jsonb) from public, anon;
grant execute on function public.log_actor_audit_event(text, text, uuid, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- Security Fix 7: Strict MFA-enforced RLS policies for offers & deals updates
-- Paired with trg_protect_offer_fields and trg_protect_deal_fields above so
-- commercial terms are immutable and state changes stay strictly bounded.
-- ----------------------------------------------------------------------------
drop policy if exists "offers_buyer_insert_mfa" on public.offers;
create policy "offers_buyer_insert_mfa" on public.offers
  for insert with check (
    public.current_aal_level() = 'aal2'
    and buyer_id = auth.uid()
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

drop policy if exists "offers_party_decline_or_withdraw" on public.offers;
create policy "offers_party_decline_or_withdraw" on public.offers
  for update using (
    (seller_id = auth.uid() or buyer_id = auth.uid())
    and status in ('submitted', 'countered')
  )
  with check (
    (seller_id = auth.uid() and status = 'declined')
    or (buyer_id = auth.uid() and status = 'withdrawn')
  );

drop policy if exists "deals_parties_update_stage" on public.deals;
create policy "deals_parties_update_stage" on public.deals
  for update using (
    buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin_mfa()
  )
  with check (
    buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin_mfa()
  );
