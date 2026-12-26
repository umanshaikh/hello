"use client";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-lg space-y-4">
        <ErrorState
          title="Unexpected application error"
          description="Something went wrong while loading this page. No sensitive details are displayed."
        />
        <div className="flex justify-center">
          <Button onClick={reset} variant="primary">
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
