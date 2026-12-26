import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  FileCheck2,
  Globe,
  Layers,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { ListingCard } from "@/components/marketplace/listing-card";
import { SearchBar } from "@/components/marketplace/search-bar";
import { SAMPLE_MARKETPLACE_LISTINGS } from "@/modules/marketplace/sample-listings";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

const CATEGORY_CARDS = [
  {
    href: "/categories/saas",
    title: "SaaS Businesses",
    description: "Recurring B2B and B2C software with predictable MRR.",
    icon: Layers,
  },
  {
    href: "/categories/ai-tools",
    title: "AI Tools",
    description: "Applied AI workflows, copilots, and usage-based products.",
    icon: Cpu,
  },
  {
    href: "/categories/mobile-apps",
    title: "Mobile Apps",
    description: "iOS and Android subscription and utility apps.",
    icon: Smartphone,
  },
  {
    href: "/categories/ecommerce",
    title: "E-commerce",
    description: "DTC brands, subscription boxes, and online stores.",
    icon: ShoppingBag,
  },
  {
    href: "/categories/websites",
    title: "Websites",
    description: "Directories, content publications, and affiliate sites.",
    icon: Globe,
  },
];

export default async function HomePage() {
  const session = await getAuthenticatedSession();
  const featured = SAMPLE_MARKETPLACE_LISTINGS.filter((l) => l.isFeatured);
  const recent = SAMPLE_MARKETPLACE_LISTINGS.slice(0, 6);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar isAuthenticated={Boolean(session)} />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-100 bg-[radial-gradient(ellipse_at_top,_rgba(109,40,217,0.08),_transparent_58%)]">
          <div className="mx-auto max-w-5xl px-4 pb-20 pt-20 text-center sm:px-6 lg:px-8 lg:pt-24">
            <Badge variant="purple" className="mb-5 px-3 py-1">
              <Sparkles className="h-3.5 w-3.5" />
              Free Beta · Built for Verified Online Acquisitions
            </Badge>

            <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-navy-900 sm:text-5xl lg:text-[3.4rem] lg:leading-[1.1]">
              Buy and sell online businesses with{" "}
              <span className="text-brand-600">real trust</span> and clarity.
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              A global marketplace for SaaS, AI tools, micro-SaaS, mobile apps,
              e-commerce stores, websites, and digital products — backed by
              transparent revenue verification and confidential data rooms.
            </p>

            <div className="mx-auto mt-8 max-w-2xl">
              <SearchBar />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/explore"
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                Explore Marketplace
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register"
                className={buttonVariants({ variant: "secondary", size: "lg" })}
              >
                List Your Business Free
              </Link>
            </div>

            <p className="mt-6 text-xs text-slate-500">
              Preview listings below use <strong>clearly labelled sample data</strong>{" "}
              and are not real businesses or verified financial records.
            </p>
          </div>
        </section>

        {/* Featured Listings */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
                Sample Showcase
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
                Featured businesses
              </h2>
            </div>
            <Link
              href="/explore?sort=featured"
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              View all listings
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {featured.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </section>

        {/* Browse Categories */}
        <section className="border-y border-slate-100 bg-slate-50/60 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
                Categories
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
                Explore by digital asset type
              </h2>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {CATEGORY_CARDS.map((cat) => {
                const Icon = cat.icon;
                return (
                  <Link
                    key={cat.href}
                    href={cat.href}
                    className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-brand-600/40 hover:shadow-sm"
                  >
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 text-sm font-semibold text-navy-900">
                      {cat.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {cat.description}
                    </p>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Recently Listed */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
                Recent Activity
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
                Recently listed businesses
              </h2>
            </div>
            <Link
              href="/explore?sort=newest"
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              Browse newest
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {recent.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </section>

        {/* Verified Businesses Explanation (Strict Honesty — No Fake Verified Cards!) */}
        <section className="border-y border-slate-100 bg-navy-950 py-16 text-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-10 lg:grid-cols-2">
              <div>
                <Badge className="border-white/15 bg-white/10 text-brand-100">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Zero Fake Badges
                </Badge>
                <h2 className="mt-4 text-3xl font-bold tracking-tight">
                  Verified businesses earn their badge through evidence.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
                  We never blend seller-entered numbers with API-synced data.
                  No live businesses have completed platform revenue
                  verification during this initial build, so sample cards are
                  never marked as platform verified.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href="/explore?verification=provider_verified"
                    className={buttonVariants({ variant: "primary", size: "md" })}
                  >
                    Filter Platform Verified
                  </Link>
                  <Link
                    href="/how-it-works#verification"
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-white/20 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10"
                  >
                    Read Verification Standards
                  </Link>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  {
                    icon: ShieldCheck,
                    title: "Platform verified",
                    desc: "Read-only Stripe API sync (Razorpay under evaluation for India).",
                    tone: "text-emerald-300",
                  },
                  {
                    icon: FileCheck2,
                    title: "Document verified",
                    desc: "Moderator-reviewed P&L or statements stored in private ClamAV-scanned R2.",
                    tone: "text-sky-300",
                  },
                  {
                    icon: Lock,
                    title: "Seller reported",
                    desc: "Clearly marked as unverified figures until substantiated.",
                    tone: "text-amber-300",
                  },
                ].map((tier) => {
                  const Icon = tier.icon;
                  return (
                    <div
                      key={tier.title}
                      className="rounded-2xl border border-white/10 bg-white/5 p-5"
                    >
                      <Icon className={`h-5 w-5 ${tier.tone}`} />
                      <h3 className="mt-3 text-sm font-semibold text-white">
                        {tier.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {tier.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              How It Works
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
              Built for safe, confidential deals
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "List confidentially",
                desc: "Hide your domain and legal name publicly. Share headline metrics without leaking sensitive IP.",
              },
              {
                step: "02",
                title: "Verify & protect docs",
                desc: "Connect read-only revenue APIs or submit private financial docs behind NDA access controls and malware scanning.",
              },
              {
                step: "03",
                title: "Negotiate directly",
                desc: "Approve qualified buyers, communicate securely in-platform, and review structured offers with MFA protection.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <span className="text-xs font-bold tracking-wider text-brand-600">
                  STEP {item.step}
                </span>
                <h3 className="mt-2 text-lg font-semibold text-navy-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* AI-Powered Business Intelligence */}
        <section className="border-t border-slate-100 bg-brand-50/40 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-10 lg:grid-cols-2">
              <div className="rounded-2xl border border-brand-100 bg-white p-7 shadow-sm">
                <div className="flex items-center gap-2.5 text-brand-700">
                  <Bot className="h-5 w-5" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    AI-Assisted Valuation Engine (Upcoming FastAPI Service)
                  </span>
                </div>
                <h3 className="mt-3 text-2xl font-bold tracking-tight text-navy-900">
                  Transparent estimates, never guesswork.
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  Our planned Python FastAPI + OpenAI service combines
                  deterministic financial multiples with explainable driver and
                  risk commentary — strictly on PII-redacted inputs.
                </p>
                <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                  Important: AI estimates are informational guidance only and
                  are <strong>never treated as verified financial information</strong>.
                </p>
              </div>

              <ul className="space-y-4">
                {[
                  "Deterministic baseline multiples clamped against realistic market ranges.",
                  "Clear explanation of growth, margin, churn, and concentration risks.",
                  "Strict PII redaction before any external AI API request.",
                  "Zero ability for AI outputs to change listing verification badges.",
                ].map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-3 text-sm text-navy-800"
                  >
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="mx-auto max-w-5xl px-4 py-20 text-center sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-slate-200 bg-navy-900 px-6 py-14 text-white shadow-lg sm:px-12">
            <h2 className="text-3xl font-bold tracking-tight">
              Ready to explore or list your online business?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
              Join our Free Beta today. Success fees and optional pro
              subscriptions will only be introduced after beta validation.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/register"
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                Create Free Account
              </Link>
              <Link
                href="/explore"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-white/20 px-6 text-base font-medium text-white transition-colors hover:bg-white/10"
              >
                Browse Listings
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
