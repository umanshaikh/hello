import Link from "next/link";
import {
  Activity,
  Briefcase,
  FileCheck2,
  Flag,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { logoutAction } from "@/modules/auth/actions";
import type { AuthenticatedSession } from "@/modules/auth/policies";

const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/listings", label: "Listings", icon: ListChecks },
  { href: "/admin/verifications", label: "Verifications", icon: FileCheck2 },
  { href: "/admin/revenue-review", label: "Revenue Review", icon: ShieldCheck },
  { href: "/admin/reports", label: "Reports", icon: Flag },
  { href: "/admin/acquisitions", label: "Acquisitions", icon: Briefcase },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: Activity },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminSidebar({
  session,
}: {
  session: AuthenticatedSession | null;
}) {
  return (
    <aside className="flex w-full flex-col border-b border-slate-800 bg-navy-950 text-slate-200 lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <Link href="/admin" className="text-sm font-bold tracking-tight text-white">
          ADMIN<span className="text-brand-100">PANEL</span>
        </Link>
        <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
          MFA AAL2
        </Badge>
      </div>

      <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-col lg:overflow-visible">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Icon className="h-4 w-4 text-brand-100" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto hidden border-t border-slate-800 p-4 lg:block">
        {session ? (
          <div className="space-y-3 text-xs">
            <div>
              <p className="font-semibold text-white">{session.displayName}</p>
              <p className="text-slate-400 truncate">{session.email}</p>
              <p className="mt-1 text-emerald-300">
                Roles: {session.roles.join(", ")} · {session.aal}
              </p>
            </div>
            <form action={logoutAction}>
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </form>
          </div>
        ) : (
          <Link
            href="/login?next=/admin"
            className="flex w-full items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-xs font-medium text-white hover:bg-brand-700"
          >
            Admin Sign In
          </Link>
        )}
      </div>
    </aside>
  );
}
