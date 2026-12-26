-- ============================================================================
-- BUSINESS-MARKETPLACE — Migration 0004: Admin, Trust Badges, AI Valuations,
-- Monetization & Deal Room (Phases 8–12)
-- Safety: Non-destructive, UUID PKs, integer minor units, ISO 4217 currencies,
--         UTC timestamps, strict RLS enabled on EVERY table.
--         NO escrow custody. NO raw card data. AI estimates NEVER alter
--         verified financial snapshots or verification badges.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Phase 8: listing_reports (moderation & private admin notes)
-- ----------------------------------------------------------------------------
create table if not exists public.listing_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete set null,
  reporter_id uuid not null references public.profiles(id) on delete restrict,
  reason text not null check (reason in (
    'suspected_fraud', 'misleading_revenue', 'confidentiality_violation',
    'spam', 'prohibited_asset', 'harassment', 'other'
  )),
  details text not null check (char_length(details) between 10 and 2000),
  status text not null default 'open'
    check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  assigned_to uuid references public.profiles(id) on delete set null,
  admin_notes text check (admin_notes is null or char_length(admin_notes) <= 3000),
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 2000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  updated_at timestamptz not null default now(),
  check (listing_id is not null or reported_user_id is not null)
);

create trigger trg_listing_reports_updated_at
  before update on public.listing_reports
  for each row execute function public.set_updated_at();

create index if not exists idx_listing_reports_status on public.listing_reports (status, created_at desc);

alter table public.listing_reports enable row level security;

create policy "listing_reports_reporter_insert" on public.listing_reports
  for insert with check (
    reporter_id = auth.uid()
    and status = 'open'
    and admin_notes is null
    and resolution_note is null
  );

create policy "listing_reports_read_own_or_mod" on public.listing_reports
  for select using (
    reporter_id = auth.uid() or public.is_mod_or_admin_mfa()
  );

create policy "listing_reports_mod_update" on public.listing_reports
  for update using (public.is_mod_or_admin_mfa())
  with check (public.is_mod_or_admin_mfa());

-- Safe view hiding private admin_notes from reporters
create or replace view public.reporter_safe_reports
with (security_invoker = true) as
select id, listing_id, reported_user_id, reason, status, resolution_note, created_at, resolved_at
from public.listing_reports;

grant select on public.reporter_safe_reports to authenticated;

-- ----------------------------------------------------------------------------
-- Phase 9: verification_badges (never sold; explicit scope, freshness & expiry)
-- ----------------------------------------------------------------------------
create table if not exists public.verification_badges (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  badge_type text not null check (badge_type in (
    'identity_verified', 'ownership_verified', 'revenue_verified', 'traffic_verified'
  )),
  verification_method text not null check (verification_method in (
    'stripe_api', 'razorpay_api', 'paddle_api', 'lemonsqueezy_api', 'manual_review'
  )),
  scope_summary text not null check (char_length(scope_summary) <= 500),
  verified_items jsonb not null default '[]'::jsonb check (jsonb_typeof(verified_items) = 'array'),
  not_verified_items jsonb not null default '[]'::jsonb check (jsonb_typeof(not_verified_items) = 'array'),
  reviewed_by uuid references public.profiles(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'expired', 'revoked')),
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (listing_id is not null or user_id is not null),
  check (expires_at > verified_at)
);

create trigger trg_verification_badges_updated_at
  before update on public.verification_badges
  for each row execute function public.set_updated_at();

create index if not exists idx_verification_badges_listing on public.verification_badges (listing_id, status);

alter table public.verification_badges enable row level security;

create policy "verification_badges_public_read_active" on public.verification_badges
  for select using (
    (status = 'active' and expires_at > now() and (
      user_id = auth.uid()
      or exists (
        select 1 from public.listings l
        where l.id = listing_id and l.status = 'published' and l.deleted_at is null
      )
    ))
    or public.is_mod_or_admin_mfa()
  );

-- Only platform service_role or MFA-verified admins/moderators can issue/revoke badges
create policy "verification_badges_mod_write" on public.verification_badges
  for all using (public.is_mod_or_admin_mfa())
  with check (public.is_mod_or_admin_mfa());

-- ----------------------------------------------------------------------------
-- Phase 10: ai_valuations (ESTIMATES ONLY — never verified financial data)
-- ----------------------------------------------------------------------------
create table if not exists public.ai_valuations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  input_hash text not null,
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  estimated_low_minor bigint not null check (estimated_low_minor >= 0),
  estimated_mid_minor bigint not null check (estimated_mid_minor >= estimated_low_minor),
  estimated_high_minor bigint not null check (estimated_high_minor >= estimated_mid_minor),
  implied_multiple numeric(6,2),
  methodology text not null,
  assumptions jsonb not null default '[]'::jsonb,
  confidence_limitations jsonb not null default '[]'::jsonb,
  missing_information jsonb not null default '[]'::jsonb,
  risk_factors jsonb not null default '[]'::jsonb,
  model_version text not null,
  is_estimate_only boolean not null default true check (is_estimate_only = true),
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_valuations_listing on public.ai_valuations (listing_id, created_at desc);

alter table public.ai_valuations enable row level security;

create policy "ai_valuations_owner_or_requester_read" on public.ai_valuations
  for select using (
    requested_by = auth.uid()
    or (listing_id is not null and public.is_listing_owner(listing_id))
    or public.is_admin_mfa()
  );

-- ----------------------------------------------------------------------------
-- Phase 11: Configurable Monetization (NO raw card data; NO escrow custody)
-- ----------------------------------------------------------------------------
create table if not exists public.subscription_plans (
  code text primary key check (code in ('free', 'seller_pro', 'seller_business', 'buyer_pro', 'enterprise')),
  name text not null,
  audience text not null check (audience in ('all', 'seller', 'buyer', 'enterprise')),
  description text not null,
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  monthly_price_minor integer not null default 0 check (monthly_price_minor >= 0),
  annual_price_minor integer not null default 0 check (annual_price_minor >= 0),
  trial_days integer not null default 0 check (trial_days >= 0 and trial_days <= 90),
  entitlements jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create trigger trg_subscription_plans_updated_at
  before update on public.subscription_plans
  for each row execute function public.set_updated_at();

alter table public.subscription_plans enable row level security;

create policy "subscription_plans_public_read" on public.subscription_plans
  for select using (is_active = true or public.is_admin_mfa());

create policy "subscription_plans_admin_write" on public.subscription_plans
  for all using (public.is_admin_mfa())
  with check (public.is_admin_mfa());

create table if not exists public.featured_placements (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  purchased_by uuid not null references public.profiles(id) on delete restrict,
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'refunded', 'failed')),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  is_sponsored boolean not null default true check (is_sponsored = true),
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor >= 0),
  created_at timestamptz not null default now(),
  check (expires_at > starts_at)
);

alter table public.featured_placements enable row level security;

create policy "featured_placements_read" on public.featured_placements
  for select using (
    (payment_status = 'paid' and starts_at <= now() and expires_at > now())
    or purchased_by = auth.uid()
    or public.is_admin_mfa()
  );

create table if not exists public.billing_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  provider text not null check (provider in ('stripe', 'razorpay', 'manual')),
  external_payment_id text unique,
  transaction_type text not null check (transaction_type in (
    'subscription', 'featured_listing', 'ai_valuation_report',
    'verification_review_effort', 'success_commission', 'refund'
  )),
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor >= 0),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'refunded')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_billing_transactions_updated_at
  before update on public.billing_transactions
  for each row execute function public.set_updated_at();

alter table public.billing_transactions enable row level security;

create policy "billing_transactions_own_or_admin_read" on public.billing_transactions
  for select using (user_id = auth.uid() or public.is_admin_mfa());

create table if not exists public.commission_records (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null unique references public.deals(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  deal_value_minor bigint not null check (deal_value_minor > 0),
  rate_bps integer not null check (rate_bps >= 0 and rate_bps <= 2000), -- max 20% hard cap
  commission_minor bigint not null check (commission_minor >= 0),
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  status text not null default 'pending_legal_review'
    check (status in ('pending_legal_review', 'waived_beta', 'invoiced', 'paid', 'disputed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_commission_records_updated_at
  before update on public.commission_records
  for each row execute function public.set_updated_at();

alter table public.commission_records enable row level security;

create policy "commission_records_party_or_admin_read" on public.commission_records
  for select using (seller_id = auth.uid() or public.is_admin_mfa());

-- ----------------------------------------------------------------------------
-- Phase 12: Deal Milestones & Document Access Logs (private R2 auditing)
-- ----------------------------------------------------------------------------
create table if not exists public.deal_milestones (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 160),
  category text not null check (category in (
    'nda', 'loi', 'financial_dd', 'technical_dd', 'legal_dd', 'asset_transfer', 'handover'
  )),
  is_completed boolean not null default false,
  completed_by uuid references public.profiles(id) on delete set null,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_deal_milestones_deal on public.deal_milestones (deal_id, sort_order);

alter table public.deal_milestones enable row level security;

create policy "deal_milestones_parties_read_write" on public.deal_milestones
  for all using (
    exists (
      select 1 from public.deals d
      where d.id = deal_id and (d.buyer_id = auth.uid() or d.seller_id = auth.uid())
    )
    or public.is_admin_mfa()
  )
  with check (
    exists (
      select 1 from public.deals d
      where d.id = deal_id and (d.buyer_id = auth.uid() or d.seller_id = auth.uid())
    )
    or public.is_admin_mfa()
  );

create table if not exists public.document_access_logs (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.data_room_documents(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (action in ('upload_presigned', 'upload_confirmed', 'download_presigned', 'access_revoked', 'scan_infected')),
  ip_hash text,
  created_at timestamptz not null default now()
);

create index if not exists idx_document_access_logs_doc on public.document_access_logs (document_id, created_at desc);

alter table public.document_access_logs enable row level security;

create policy "document_access_logs_owner_or_admin_read" on public.document_access_logs
  for select using (
    public.is_listing_owner(listing_id) or public.is_admin_mfa()
  );

create trigger trg_document_access_logs_immutable
  before update or delete on public.document_access_logs
  for each row execute function public.deny_mutation();
