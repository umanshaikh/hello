# Project Overview

## 1. Purpose & Vision

**BUSINESS-MARKETPLACE** (working project name; final brand, domain, and legal jurisdiction deferred) is a global online marketplace inspired by TrustMRR where founders, indie hackers, operators, and investors can buy and sell verified online businesses and digital assets.

Online business marketplaces suffer from three core problems:
1. **Unverified claims:** Inflated screenshots, fake MRR, and cherry-picked revenue windows erode buyer trust.
2. **Opaque pricing:** First-time sellers struggle to price assets fairly; buyers struggle to compare deals across asset types.
3. **Unsafe transactions & leaks:** Sharing P&Ls, customer metrics, and private URLs too early leaks sensitive business data.

This platform solves all three through **provider-backed revenue verification**, **transparent AI-assisted valuations**, and **gated buyer–seller communication with private virtual data rooms**.

---

## 2. Supported Asset Categories

All seven categories share a common core listing schema (`listings`) plus category-specific metadata (`listing_attributes`) so the platform stays flexible without creating seven disconnected tables.

| Category Code | Asset Type | Key Evaluation Metrics | Typical Verification Sources |
| :--- | :--- | :--- | :--- |
| `saas` | SaaS Businesses | MRR, ARR, net revenue retention, churn, CAC/LTV, tech stack | Stripe, Paddle, Lemon Squeezy, bank/P&L |
| `ai_tool` | AI Tools | MRR/usage revenue, API cost margin, model dependency, active users | Stripe, billing provider, usage logs |
| `micro_saas` | Micro-SaaS Products | MRR, profit margin, weekly maintenance hours, organic traffic | Stripe, Lemon Squeezy, Paddle |
| `website` | Websites | Monthly revenue, ad/affiliate split, organic sessions, DR/SEO health | AdSense/Ezoic/Mediavine reports, analytics |
| `mobile_app` | Mobile Applications | IAP/subscription revenue, downloads, DAU/MAU, app store rating | RevenueCat, App Store Connect, Google Play |
| `ecommerce` | E-commerce Businesses | GMV, net margin, AOV, repeat purchase rate, inventory/supplier model | Shopify, WooCommerce, Stripe, P&L |
| `digital_product` | Digital Products | Total/monthly sales, refund rate, platform fees, distribution channel | Gumroad, Lemon Squeezy, Stripe |

*(Phase 1–3 planning starts with **Stripe** read-only API verification plus **manual document review**, while **evaluating Razorpay for Indian businesses**. Additional connectors such as Lemon Squeezy, Paddle, Shopify, RevenueCat, and analytics are planned for later phases.)*

---

## 3. Target Personas & Roles

A single user account can both buy and sell (for example, a founder who exits a micro-SaaS and buys an AI tool). Permissions are managed via explicit roles plus resource ownership checks.

| Role | Description | Key Capabilities |
| :--- | :--- | :--- |
| **Visitor (Unauthenticated)** | Browsing public marketplace | Search/filter public listings, view redacted metrics, view public verification badges |
| **Buyer** | Individual or investor acquiring assets | Save/watchlist listings, request NDA/data room access, message sellers, submit offers, run AI comparison notes |
| **Seller** | Founder/owner selling an asset | Create drafts, connect read-only revenue accounts, request AI valuation, upload private docs, approve buyer NDAs, negotiate offers |
| **Moderator / Reviewer** | Trust & Safety staff | Review flagged listings, verify manually uploaded proof documents, approve/reject listings, handle reports |
| **Admin** | Platform operator | Full operational oversight, role management, dispute handling, audit log inspection, feature flags |
| **Auditor (Read-Only)** | Compliance / security reviewer (optional) | Read-only access to audit logs, verification histories, and security alerts |

---

## 4. Core User Journeys

### A. Seller Journey (List → Verify → Value → Exit)
1. Sign up, verify email, and enable MFA (**recommended** for sellers; **required** before sensitive financial operations such as connecting revenue providers or accepting offers).
2. Create a draft listing, choose one of the 7 asset categories, and enter core details (confidential name optional so sellers can stay anonymous publicly).
3. Connect a **read-only** revenue provider (e.g., Stripe restricted key / OAuth) or upload supporting financial documents to the private R2 bucket.
4. System computes verified metrics and assigns a trust badge: `provider_verified`, `document_verified`, or `self_reported`.
5. Seller runs an **AI-powered valuation** returning a low/mid/high range, revenue/profit multiple benchmarks, positive value drivers, risk flags, and confidence score.
6. Seller uploads confidential due-diligence files (P&L, tax docs, architecture notes, transfer checklist) to the listing's **Virtual Data Room**.
7. Listing goes through automated safety checks + moderator review before becoming `published`.
8. Seller approves qualified buyer requests, enforces NDA acceptance, answers questions in secure messaging, reviews offers, and progresses the accepted deal to closing/transfer.

### B. Buyer Journey (Discover → Vet → Negotiate → Acquire)
1. Browse and filter public listings by category, asking price, MRR/profit, multiple, age, country, and verification status.
2. Inspect redacted financial trends (e.g., 12-month MRR curve) and AI valuation summary without exposing private URLs or seller PII.
3. Sign in and request access to a listing (signing a click-wrap mutual NDA if required by the seller).
4. Once approved, access private listing details, download watermarked/logged data room files via short-lived signed URLs, and message the seller securely.
5. Submit a formal offer (price, terms, structure) or counter-offer; track deal milestones and eventual handoff checklist.

### C. Admin / Moderator Journey
1. Review submission queue (listing completeness, spam/fraud signals from FastAPI, verified revenue discrepancies).
2. Approve, request changes, or reject listings — every action writes an immutable audit log entry.
3. Respond to user reports, freeze suspicious accounts/listings, inspect anomaly alerts, and monitor system health.

---

## 5. High-Level Principles

1. **Trust through transparency:** Clearly show *how* every revenue number was verified and *when* it was last synced. Never blend self-reported and API-verified figures silently.
2. **Confidentiality by default:** Sellers can list anonymously ("B2B SaaS — $8.5k MRR") until a buyer passes approval and NDA gating.
3. **AI assists, never verifies or decides alone:** AI valuations are **never treated as verified financial information**. They are clearly labeled as **estimates**, paired with deterministic financial formulas and explanations, never guaranteed appraisals or substitutes for verified provider/document records.
4. **Secure by design:** Security controls (RLS, RBAC, MFA for admins & sensitive financial actions, private object storage with ClamAV scanning, rate limiting, audit logs) are foundational, not post-launch patches.
5. **Global-ready from day one:** Store currency codes (`ISO 4217`), UTC timestamps, IANA time zones where needed, and avoid US-only assumptions.

---

## 6. MVP Scope vs. Future Enhancements

| Capability | MVP (Phase 1–2) | Later Phases (Phase 3+) |
| :--- | :--- | :--- |
| Public directory & filters (all 7 categories) | Yes | Advanced saved searches & alerts |
| Auth (email/OAuth/MFA) & multi-role profiles | Yes | Organization/team buyer workspaces & SSO |
| Revenue verification | Stripe + manual doc review (evaluating Razorpay for Indian businesses) | Razorpay rollout (if approved), Lemon Squeezy, Paddle, Shopify, RevenueCat, GA4 |
| AI Valuation | Hybrid formula + OpenAI structured estimate (never verified data) | Comparable-deal ML tuning using closed platform sales |
| Secure Messaging & Offers | In-app threads + Resend email alerts + offer/counter-offer workflow | Real-time typing/presence, enhanced email relay |
| Virtual Data Room (R2) | NDA-gated private docs, self-hosted ClamAV scan, signed URLs & audit logs | Dynamic PDF watermarking, granular folder ACLs |
| Payments / Escrow | **Not implemented** (no custody/escrow inside platform) | External partner handoff guidance only (if needed later) |
| Listing Fees / Monetization | **Free beta** | Success fees and subscriptions introduced later |

---

## 7. Non-Goals (Out of Scope for Now)

- **Implementing escrow, banking, or funds custody:** The platform will **not** implement escrow or hold acquisition funds.
- **Treating AI outputs as verified financial data:** AI valuations and summaries are informational estimates only.
- Giving sellers or buyers direct raw SQL/storage credentials.
- Scraping third-party sites in violation of their Terms of Service to verify revenue.
- Implementing full legal contract advice (platform provides standard template placeholders marked for legal review once jurisdiction is decided).

---

## 8. Success Metrics (KPIs)

- **Trust:** % of published listings with `provider_verified` revenue; % of flagged listings caught before publication.
- **Marketplace Liquidity:** Time to first qualified inquiry; % of approved NDAs leading to an offer; completed deals per quarter.
- **AI Quality:** Valuation turnaround time (< 10s p95); seller/buyer helpfulness rating; drift between AI range and actual accepted offer price.
- **Security & Reliability:** Zero cross-tenant data leaks; API uptime >= 99.9%; p95 page load < 1.5s; p95 BFF read API < 250ms.
