import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

/**
 * Force dynamic rendering so every HTML response receives the matching
 * per-request cryptographic CSP nonce injected by middleware.ts (FE-01).
 * Do not weaken script-src with 'unsafe-inline' or 'unsafe-eval' in production.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "BUSINESS-MARKETPLACE — Buy & Sell Verified Online Businesses",
    template: "%s | BUSINESS-MARKETPLACE",
  },
  description:
    "Global marketplace for acquiring SaaS, AI tools, micro-SaaS, mobile apps, e-commerce stores, websites, and digital products with transparent revenue verification.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const hdrs = await headers();
  const nonce = hdrs.get("x-nonce") ?? undefined;

  return (
    <html lang="en" data-csp-nonce={nonce}>
      <body className="min-h-screen bg-white text-navy-900 antialiased">
        {children}
      </body>
    </html>
  );
}
