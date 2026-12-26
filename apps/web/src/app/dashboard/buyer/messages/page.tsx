import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { MessageComposer } from "@/components/dashboard/buyer-controls";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAuthenticatedSession } from "@/modules/auth/authorization";

export const metadata = { title: "Buyer Messages" };

export default async function BuyerMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ thread?: string }>;
}) {
  const params = await searchParams;
  const session = await getAuthenticatedSession();
  const supabase = await createServerSupabaseClient();

  const { data: conversations } =
    supabase && session
      ? await supabase
          .from("conversations")
          .select("id, listing_id, status, last_message_at, listings(title)")
          .or(`buyer_id.eq.${session.userId},seller_id.eq.${session.userId}`)
          .order("last_message_at", { ascending: false, nullsFirst: false })
      : { data: [] };

  const threadList = conversations ?? [];
  const activeThreadId =
    threadList.find((c) => c.id === params.thread)?.id ?? threadList[0]?.id;

  const { data: messages } =
    supabase && session && activeThreadId
      ? await supabase
          .from("messages")
          .select("id, sender_id, body, created_at")
          .eq("conversation_id", activeThreadId)
          .order("created_at", { ascending: true })
          .limit(100)
      : { data: [] };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">
          Buyer–Seller Messages
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Protected conversations restricted strictly to thread participants via
          server-side checks and PostgreSQL RLS.
        </p>
      </div>

      {threadList.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-5 w-5" />}
          title="No conversations yet"
          description="Open a listing once Supabase is connected to start a private inquiry with the seller."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="text-base">Conversations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {threadList.map((thread) => {
                const active = thread.id === activeThreadId;
                const title =
                  (thread.listings as { title?: string } | null)?.title ??
                  "Listing inquiry";
                return (
                  <Link
                    key={thread.id}
                    href={`/dashboard/buyer/messages?thread=${thread.id}`}
                    className={
                      active
                        ? "block rounded-xl border border-brand-600 bg-brand-50 p-3 text-sm"
                        : "block rounded-xl border border-slate-200 bg-white p-3 text-sm hover:bg-slate-50"
                    }
                  >
                    <p className="font-semibold text-navy-900 line-clamp-1">{title}</p>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                      <Badge variant="neutral">{thread.status}</Badge>
                      <span>
                        {thread.last_message_at
                          ? new Date(thread.last_message_at).toLocaleDateString("en-US")
                          : "New"}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </CardContent>
          </Card>

          <Card className="flex flex-col lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Messages</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-4">
              <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
                {(messages ?? []).length === 0 ? (
                  <p className="text-sm text-slate-500">No messages in this thread yet.</p>
                ) : (
                  (messages ?? []).map((msg) => {
                    const isMine = msg.sender_id === session?.userId;
                    return (
                      <div
                        key={msg.id}
                        className={isMine ? "ml-auto max-w-[80%]" : "mr-auto max-w-[80%]"}
                      >
                        <div
                          className={
                            isMine
                              ? "rounded-2xl bg-brand-600 px-4 py-2.5 text-sm text-white"
                              : "rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-navy-900"
                          }
                        >
                          {/* Auto-escaped plain text — prevents XSS */}
                          {msg.body}
                        </div>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {new Date(msg.created_at).toLocaleString("en-US")}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              {activeThreadId ? (
                <MessageComposer conversationId={activeThreadId} />
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
