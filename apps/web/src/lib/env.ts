/**
 * Safe environment variable helpers.
 * Only NEXT_PUBLIC_* variables may ever be accessed in browser code.
 */
export function getPublicSupabaseConfig(): {
  url: string;
  anonKey: string;
} | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return null;
  }
  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return getPublicSupabaseConfig() !== null;
}

export function getAppUrl(): string {
  const url = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (url && (url.startsWith("https://") || url.startsWith("http://"))) {
    return url.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}
