import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <p className="text-sm font-semibold text-brand-600">404</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-navy-900">
          Page not found
        </h1>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          The page or listing you requested could not be found or is no longer
          available.
        </p>
        <div className="mt-6 flex gap-3">
          <Link href="/" className={buttonVariants({ variant: "primary" })}>
            Return Home
          </Link>
          <Link href="/explore" className={buttonVariants({ variant: "secondary" })}>
            Explore Listings
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
