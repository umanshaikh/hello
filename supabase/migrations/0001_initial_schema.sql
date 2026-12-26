-- ============================================================================
-- BUSINESS-MARKETPLACE — Migration 0001: Initial Schema (20 Core Tables)
-- Engine: Supabase PostgreSQL 15+/16+
-- Safety: Non-destructive, idempotent extensions, UUID PKs, UTC timestamps,
--         integer minor units for all money, ISO 4217 currency codes.
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles (1:1 extension of auth.users)
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 80),
  avatar_key text,
  bio text check (bio is null or char_length(bio) <= 500),
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  account_intent text not null default 'both'
    check (account_intent in ('buyer', 'seller', 'both')),
  buyer_verified boolean not null default false,
  status text not null default 'active'
    check (status in ('active', 'restricted', 'suspended', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. user_roles (multi-role support; never stored in user-editable columns)
-- ----------------------------------------------------------------------------
create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('buyer', 'seller', 'moderator', 'admin')),
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create index idx_user_roles_role on public.user_roles (role);

-- Auto-create profile + default buyer/seller roles on auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_display_name text;
  v_intent text;
begin
  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(coalesce(new.email, 'user'), '@', 1),
    'Member'
  );
  v_display_name := left(v_display_name, 80);
  if char_length(v_display_name) < 2 then
    v_display_name := 'Member';
  end if;

  v_intent := coalesce(new.raw_user_meta_data ->> 'account_intent', 'both');
  if v_intent not in ('buyer', 'seller', 'both') then
    v_intent := 'both';
  end if;

  insert into public.profiles (id, display_name, account_intent)
  values (new.id, v_display_name, v_intent)
  on conflict (id) do nothing;

  if v_intent in ('buyer', 'both') then
    insert into public.user_roles (user_id, role) values (new.id, 'buyer')
    on conflict do nothing;
  end if;
  if v_intent in ('seller', 'both') then
    insert into public.user_roles (user_id, role) values (new.id, 'seller')
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. listings (PUBLIC-safe fields ONLY — never store confidential URLs here)
-- ----------------------------------------------------------------------------
create table public.listings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  seller_id uuid not null references public.profiles(id) on delete restrict,
  category text not null check (category in (
    'saas', 'ai_tool', 'micro_saas', 'website',
    'mobile_app', 'ecommerce', 'digital_product'
  )),
  title text not null check (char_length(title) between 5 and 120),
  tagline text not null check (char_length(tagline) between 10 and 200),
  description text not null check (char_length(description) between 40 and 5000),
  is_confidential boolean not null default true,
  nda_required boolean not null default true,
  asking_price_minor bigint not null check (asking_price_minor > 0),
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  mrr_minor bigint check (mrr_minor is null or mrr_minor >= 0),
  monthly_profit_minor bigint,
  business_age_months integer not null default 0 check (business_age_months >= 0 and business_age_months <= 600),
  growth_rate_bps integer, -- basis points (e.g., 1450 = +14.50%)
  verification_tier text not null default 'unverified'
    check (verification_tier in ('unverified', 'self_reported', 'document_verified', 'provider_verified')),
  last_verified_at timestamptz,
  is_featured boolean not null default false,
  profile_views integer not null default 0 check (profile_views >= 0),
  status text not null default 'draft' check (status in (
    'draft', 'pending_review', 'changes_requested', 'published',
    'under_offer', 'sold', 'paused', 'rejected', 'archived'
  )),
  published_at timestamptz,
  search_vector tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(tagline, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(category, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger trg_listings_updated_at
  before update on public.listings
  for each row execute function public.set_updated_at();

create index idx_listings_seller on public.listings (seller_id);
create index idx_listings_browse on public.listings (status, category, asking_price_minor) where deleted_at is null;
create index idx_listings_mrr on public.listings (status, mrr_minor desc nulls last) where deleted_at is null;
create index idx_listings_verified on public.listings (status, verification_tier, published_at desc nulls last) where deleted_at is null;
create index idx_listings_search on public.listings using gin (search_vector);
create index idx_listings_title_trgm on public.listings using gin (title gin_trgm_ops);

-- ----------------------------------------------------------------------------
-- 4. listing_private_details (CONFIDENTIAL — strictly separated table)
-- ----------------------------------------------------------------------------
create table public.listing_private_details (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  business_name text check (business_name is null or char_length(business_name) <= 120),
  website_url text check (website_url is null or website_url ~ '^https?://'),
  legal_entity text check (legal_entity is null or char_length(legal_entity) <= 160),
  transfer_assets_summary text check (transfer_assets_summary is null or char_length(transfer_assets_summary) <= 2000),
  seller_reason text check (seller_reason is null or char_length(seller_reason) <= 1500),
  updated_at timestamptz not null default now()
);

create trigger trg_listing_private_updated_at
  before update on public.listing_private_details
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. listing_attributes (category-specific JSONB metadata)
-- ----------------------------------------------------------------------------
create table public.listing_attributes (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  schema_version integer not null default 1 check (schema_version >= 1),
  attributes jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  updated_at timestamptz not null default now()
);

create trigger trg_listing_attributes_updated_at
  before update on public.listing_attributes
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. business_metrics (aggregate KPIs; zero customer PII)
-- ----------------------------------------------------------------------------
create table public.business_metrics (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  metric_date date not null,
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  mrr_minor bigint check (mrr_minor is null or mrr_minor >= 0),
  arr_minor bigint check (arr_minor is null or arr_minor >= 0),
  monthly_profit_minor bigint,
  gross_margin_bps integer check (gross_margin_bps is null or gross_margin_bps between -10000 and 10000),
  churn_rate_bps integer check (churn_rate_bps is null or churn_rate_bps between 0 and 10000),
  active_customers integer check (active_customers is null or active_customers >= 0),
  monthly_visitors integer check (monthly_visitors is null or monthly_visitors >= 0),
  source_tier text not null default 'self_reported'
    check (source_tier in ('self_reported', 'document_verified', 'provider_verified')),
  created_at timestamptz not null default now(),
  unique (listing_id, metric_date, source_tier)
);

create index idx_business_metrics_listing_date on public.business_metrics (listing_id, metric_date desc);

-- ----------------------------------------------------------------------------
-- 7. revenue_connections (read-only provider metadata; NEVER plaintext keys)
-- ----------------------------------------------------------------------------
create table public.revenue_connections (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  provider text not null check (provider in (
    'stripe', 'manual', 'razorpay', 'lemonsqueezy',
    'paddle', 'shopify', 'revenuecat'
  )),
  external_account_id text,
  secret_ref text, -- Encrypted Vault/KMS reference ONLY; never exposed to client
  scope_verified text not null default 'read_only' check (scope_verified = 'read_only'),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'sync_error', 'revoked', 'disconnected')),
  last_synced_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, provider)
);

create trigger trg_revenue_connections_updated_at
  before update on public.revenue_connections
  for each row execute function public.set_updated_at();

create index idx_revenue_connections_listing on public.revenue_connections (listing_id);

-- ----------------------------------------------------------------------------
-- 8. revenue_snapshots (immutable period financial snapshots; no customer PII)
-- ----------------------------------------------------------------------------
create table public.revenue_snapshots (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  connection_id uuid references public.revenue_connections(id) on delete set null,
  period_start date not null,
  period_end date not null,
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  gross_revenue_minor bigint not null check (gross_revenue_minor >= 0),
  refunds_minor bigint not null default 0 check (refunds_minor >= 0),
  net_revenue_minor bigint not null,
  mrr_minor bigint check (mrr_minor is null or mrr_minor >= 0),
  active_customers integer check (active_customers is null or active_customers >= 0),
  churn_rate_bps integer check (churn_rate_bps is null or churn_rate_bps between 0 and 10000),
  source_tier text not null
    check (source_tier in ('self_reported', 'document_verified', 'provider_verified')),
  anomaly_flags jsonb not null default '[]'::jsonb check (jsonb_typeof(anomaly_flags) = 'array'),
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create index idx_revenue_snapshots_listing_period
  on public.revenue_snapshots (listing_id, period_start desc);

-- ----------------------------------------------------------------------------
-- 9. business_verifications (review workflow & evidence audit)
-- ----------------------------------------------------------------------------
create table public.business_verifications (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  verification_type text not null
    check (verification_type in ('ownership', 'revenue_provider', 'document_review', 'identity')),
  provider text,
  status text not null default 'pending'
    check (status in ('pending', 'in_review', 'verified', 'rejected', 'expired', 'revoked')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewer_notes text check (reviewer_notes is null or char_length(reviewer_notes) <= 2000),
  evidence_summary jsonb not null default '{}'::jsonb,
  verified_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_business_verifications_updated_at
  before update on public.business_verifications
  for each row execute function public.set_updated_at();

create index idx_business_verifications_listing on public.business_verifications (listing_id, status);

-- ----------------------------------------------------------------------------
-- 10. data_room_documents (private Cloudflare R2 metadata + ClamAV scan gate)
-- ----------------------------------------------------------------------------
create table public.data_room_documents (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  object_key text not null unique,
  original_filename text not null check (char_length(original_filename) between 1 and 255),
  doc_category text not null check (doc_category in (
    'pnl', 'tax_return', 'bank_statement', 'traffic_report',
    'tech_overview', 'legal_contract', 'other'
  )),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 26214400), -- 25 MB cap
  sha256_checksum text check (sha256_checksum is null or sha256_checksum ~ '^[a-f0-9]{64}$'),
  access_level text not null default 'approved_nda'
    check (access_level in ('approved_nda', 'final_offer_only', 'admin_review_only')),
  scan_status text not null default 'pending_upload'
    check (scan_status in ('pending_upload', 'quarantined', 'scanning', 'clean', 'infected', 'rejected')),
  scanned_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_data_room_docs_listing on public.data_room_documents (listing_id, scan_status) where deleted_at is null;

-- ----------------------------------------------------------------------------
-- 11. access_requests (buyer requests to unlock confidential details/docs)
-- ----------------------------------------------------------------------------
create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  message text check (message is null or char_length(message) <= 1000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'revoked')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);

create trigger trg_access_requests_updated_at
  before update on public.access_requests
  for each row execute function public.set_updated_at();

create index idx_access_requests_buyer on public.access_requests (buyer_id, status);
create index idx_access_requests_listing on public.access_requests (listing_id, status);

-- ----------------------------------------------------------------------------
-- 12. nda_acceptances (append-only evidence record)
-- ----------------------------------------------------------------------------
create table public.nda_acceptances (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  nda_version text not null,
  nda_document_hash text not null check (nda_document_hash ~ '^[a-f0-9]{64}$'),
  ip_hash text,
  user_agent text check (user_agent is null or char_length(user_agent) <= 500),
  accepted_at timestamptz not null default now(),
  unique (listing_id, buyer_id, nda_version)
);

create index idx_nda_acceptances_listing_buyer on public.nda_acceptances (listing_id, buyer_id);

-- ----------------------------------------------------------------------------
-- 13. conversations & 14. messages (secure buyer-seller communication)
-- ----------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'open' check (status in ('open', 'closed', 'frozen')),
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id),
  unique (listing_id, buyer_id)
);

create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create index idx_conversations_buyer on public.conversations (buyer_id, last_message_at desc nulls last);
create index idx_conversations_seller on public.conversations (seller_id, last_message_at desc nulls last);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 4000),
  attachment_doc_id uuid references public.data_room_documents(id) on delete set null,
  moderation_status text not null default 'clean'
    check (moderation_status in ('clean', 'flagged', 'hidden')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_messages_conversation_created on public.messages (conversation_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 15. offers & 16. deals (NO escrow custody implemented in platform)
-- ----------------------------------------------------------------------------
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete restrict,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  parent_offer_id uuid references public.offers(id) on delete set null,
  amount_minor bigint not null check (amount_minor > 0),
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  structure text not null check (structure in ('all_cash', 'seller_financing', 'earnout', 'mixed')),
  terms_summary text not null check (char_length(terms_summary) between 10 and 2000),
  expires_at timestamptz,
  status text not null default 'submitted'
    check (status in ('submitted', 'countered', 'accepted', 'declined', 'withdrawn', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);

create trigger trg_offers_updated_at
  before update on public.offers
  for each row execute function public.set_updated_at();

create index idx_offers_listing on public.offers (listing_id, status);
create index idx_offers_buyer on public.offers (buyer_id, created_at desc);
create index idx_offers_seller on public.offers (seller_id, created_at desc);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete restrict,
  accepted_offer_id uuid not null unique references public.offers(id) on delete restrict,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid not null references public.profiles(id) on delete restrict,
  agreed_price_minor bigint not null check (agreed_price_minor > 0),
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  stage text not null default 'loi_signed'
    check (stage in ('loi_signed', 'due_diligence', 'asset_transfer', 'completed', 'cancelled', 'disputed')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);

create trigger trg_deals_updated_at
  before update on public.deals
  for each row execute function public.set_updated_at();

create index idx_deals_buyer on public.deals (buyer_id);
create index idx_deals_seller on public.deals (seller_id);

-- ----------------------------------------------------------------------------
-- 17. subscriptions (future monetization schema; free beta is active now)
-- ----------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_code text not null default 'free_beta'
    check (plan_code in ('free_beta', 'seller_pro', 'buyer_pro', 'enterprise')),
  status text not null default 'active'
    check (status in ('trialing', 'active', 'past_due', 'cancelled', 'paused')),
  provider text check (provider is null or provider in ('stripe', 'razorpay', 'manual')),
  external_subscription_id text unique,
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  price_minor bigint not null default 0 check (price_minor >= 0),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

create index idx_subscriptions_user on public.subscriptions (user_id, status);

-- ----------------------------------------------------------------------------
-- 18. notifications (in-app notifications; emails sent via Resend)
-- ----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null check (char_length(title) between 1 and 160),
  body text check (body is null or char_length(body) <= 500),
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_notifications_user_unread on public.notifications (user_id, created_at desc) where read_at is null;

-- ----------------------------------------------------------------------------
-- 19. webhook_events (idempotency & replay protection)
-- ----------------------------------------------------------------------------
create table public.webhook_events (
  provider text not null,
  external_event_id text not null,
  status text not null default 'received' check (status in ('received', 'processed', 'failed')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error_code text,
  primary key (provider, external_event_id)
);

-- ----------------------------------------------------------------------------
-- 20. audit_logs (append-only security & compliance log)
-- ----------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text,
  action text not null,
  resource_type text not null,
  resource_id uuid,
  request_id text,
  ip_hash text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_audit_logs_created on public.audit_logs (created_at desc);
create index idx_audit_logs_actor on public.audit_logs (actor_id, created_at desc);
create index idx_audit_logs_resource on public.audit_logs (resource_type, resource_id);
