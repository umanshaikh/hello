# Production Launch Readiness Checklist

> **Disclaimer:** Legal items below are engineering review checklists only — **not legal advice**. Obtain qualified legal counsel in your target jurisdiction (including Indian and international obligations as applicable) before production launch.

## 1. Legal & Operational Review (Requires Qualified Counsel)
- [ ] Terms of Service (platform role, non-escrow statement, dispute limits)
- [ ] Privacy Policy (data collected, Supabase/Cloudflare/OpenAI/Resend/Stripe/Razorpay sub-processors)
- [ ] Cookie Policy (essential auth cookies + analytics consent if added)
- [ ] Seller Agreement (accuracy representations, verification rights)
- [ ] Buyer Agreement (NDA compliance, independent due-diligence obligation)
- [ ] Mutual NDA Template (replace beta placeholder text & recompute SHA-256 hash)
- [ ] Revenue Verification Disclaimer (scope, freshness, never sold)
- [ ] AI Valuation Disclaimer (estimates only, never guaranteed sale price or verified fact)
- [ ] Refund Policy (for future paid subscriptions / review effort fees)
- [ ] Commission / Success-Fee Disclosure (transparent rates, legal review prior to enabling)
- [ ] Data Retention & Erasure Procedure (GDPR / India DPDP readiness)

## 2. Final Technical Launch Gates
- [ ] Authentication tests pass against Staging Supabase Auth
- [ ] Authorization tests pass (multi-role, seller ownership, buyer isolation)
- [ ] RLS negative tests pass across two separate real Staging accounts
- [ ] Admin & Moderator MFA (`AAL2`) enforced and verified end-to-end
- [ ] Stripe & Razorpay signed webhook tests pass (valid + invalid + replay)
- [ ] Private Cloudflare R2 upload/download tests pass (no public URLs, short expiry)
- [ ] Self-hosted ClamAV malware scanning tested (EICAR test file blocked & quarantined)
- [ ] Supabase Pro PITR enabled and quarterly backup restore drill completed
- [ ] Realistic load test executed against Staging environment (recorded RPS/p50/p95/errors)
- [ ] Observability, structured logs, health checks (`/api/v1/health/*`), and uptime alerts active
- [ ] Dependency vulnerability scan (`pnpm audit`) & SAST clean of critical/high issues
- [ ] Production secrets audited (zero `NEXT_PUBLIC_` secret leaks, zero shared Staging/Prod keys)
- [ ] Rollback plan rehearsed and explicit human go-live sign-off recorded
