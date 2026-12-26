import { Info } from "lucide-react";
import { redirect } from "next/navigation";
import { BuyerSidebar } from "@/components/dashboard/buyer-sidebar";
import { isSupabaseConfigured } from "@/lib/env";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export default async function BuyerDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const configured = isSupabaseConfigured();
  const session = await getAuthenticatedSession();

  if (configured && !session) {
    redirect("/login?next=/dashboard/buyer");
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50/60 lg:flex-row">
      <BuyerSidebar session={session} />
      <div className="flex-1">
        {!configured ? (
          <div className="border-b border-amber-200 bg-amber-50 px-6 py-3 text-xs text-amber-900">
            <span className="inline-flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0" />
              <span>
                <strong>Supabase not configured:</strong> Showing protected
                buyer dashboard shell with empty live-data states. No fake auth
                or fabricated records are shown.
              </span>
            </span>
          </div>
        ) : null}
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
