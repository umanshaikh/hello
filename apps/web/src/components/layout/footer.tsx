import Link from "next/link";
import { ShieldCheck } from "lucide-react";

const FOOTER_GROUPS = [
  {
    title: "Marketplace",
    links: [
      { label: "Explore Listings", href: "/explore" },
      { label: "SaaS Businesses", href: "/categories/saas" },
      { label: "AI Tools", href: "/categories/ai-tools" },
      { label: "Mobile Apps", href: "/categories/mobile-apps" },
      { label: "E-commerce", href: "/categories/ecommerce" },
      { label: "Websites", href: "/categories/websites" },
    ],
  },
  {
    title: "Platform",
    links: [
      { label: "How It Works", href: "/how-it-works" },
      { label: "Pricing (Free Beta)", href: "/pricing" },
      { label: "Seller Dashboard", href: "/dashboard/seller" },
      { label: "Sign In", href: "/login" },
      { label: "Create Account", href: "/register" },
    ],
  },
  {
    title: "Trust & Notice",
    links: [
      { label: "Revenue Verification", href: "/how-it-works#verification" },
      { label: "Security Principles", href: "/how-it-works#security" },
      { label: "AI Estimate Disclaimer", href: "/how-it-works#ai" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-navy-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5 text-white">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600">
                <ShieldCheck className="h-4 w-4 text-white" />
              </span>
              <span className="text-sm font-bold tracking-tight">
                BUSINESS<span className="text-brand-100">MARKETPLACE</span>
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-slate-400">
              A global marketplace for buying and selling online businesses with
              transparent revenue verification, private data rooms, and
              AI-assisted valuation estimates.
            </p>
            <p className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs leading-relaxed text-slate-400">
              Free Beta preview. Sample listings shown during development are
              illustrative only and do not represent real businesses or verified
              financial records. No escrow or fund custody is provided by the
              platform.
            </p>
          </div>

          {FOOTER_GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                {group.title}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-slate-400 transition-colors hover:text-white"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} BUSINESS-MARKETPLACE (Working Name).</p>
          <p>Brand name, domain & legal jurisdiction finalized prior to launch.</p>
        </div>
      </div>
    </footer>
  );
}
