import Link from "next/link";
import {
  BarChart3,
  FileText,
  Handshake,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { logoutAction } from "@/modules/auth/actions";
import { Badge } from "@/components/ui/badge";
import type { AuthenticatedSession } from "@/modules/auth/authorization";

const SELLER_NAV = [
  { href: "/dashboard/seller", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/seller/listings", label: "My Listings", icon: FileText },
  { href: "/dashboard/seller/listings/new", label: "New Listing", icon: PlusCircle },
  { href: "/dashboard/seller/offers", label: "Offers", icon: Handshake },
  { href: "/dashboard/seller/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/seller/verification", label: "Verification", icon: ShieldCheck },
  { href: "/dashboard/seller/settings", label: "Settings", icon: Settings },
];

export function SellerSidebar({
  session,
}: {
  session: AuthenticatedSession | null;
}) {
  return (
    <aside className="flex w-full flex-col border-b border-slate-200 bg-white lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <Link href="/" className="text-sm font-bold tracking-tight text-navy-900">
          BUSINESS<span className="text-brand-600">MARKETPLACE</span>
        </Link>
        <Badge variant="purple">Seller</Badge>
      </div>

      <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-col lg:overflow-visible">
        {SELLER_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-brand-50 hover:text-brand-700"
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
        <Link
          href="/dashboard/buyer"
          className="mt-2 shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-medium text-navy-900 hover:bg-slate-50 lg:mt-4"
        >
          Switch to Buyer
        </Link>
      </nav>

      <div className="mt-auto hidden border-t border-slate-100 p-4 lg:block">
        {session ? (
          <div className="space-y-3">
            <div className="text-xs">
              <p className="font-semibold text-navy-900">{session.displayName}</p>
              <p className="text-slate-500 truncate">{session.email}</p>
              <p className="mt-1">
                MFA:{" "}
                <strong className={session.aal === "aal2" ? "text-emerald-700" : "text-amber-700"}>
                  {session.aal === "aal2" ? "Verified (AAL2)" : "AAL1 (Recommended)"}
                </strong>
              </p>
            </div>
            <form action={logoutAction}>
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </form>
          </div>
        ) : (
          <Link
            href="/login?next=/dashboard/seller"
            className="flex w-full items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-xs font-medium text-white hover:bg-brand-700"
          >
            Sign in to connect account
          </Link>
        )}
      </div>
    </aside>
  );
}
