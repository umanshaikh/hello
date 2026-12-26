"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  verifyTotpMfaAction,
  type MfaActionState,
  type MfaFactorSummary,
} from "@/modules/auth/mfa-actions";

const INITIAL: MfaActionState = { status: "idle" };

export function MfaChallengeForm({
  factors,
  nextPath,
}: {
  factors: MfaFactorSummary[];
  nextPath: string;
}) {
  const [state, action, pending] = useActionState(verifyTotpMfaAction, INITIAL);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={nextPath} />

      {state.status !== "idle" && state.message ? (
        <div
          role="alert"
          className={
            state.status === "error"
              ? "flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              : "flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
          }
        >
          {state.status === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{state.message}</span>
        </div>
      ) : null}

      {factors.length > 1 ? (
        <div>
          <label
            htmlFor="mfa-factor"
            className="mb-1.5 block text-sm font-medium text-navy-900"
          >
            Authenticator device
          </label>
          <select
            id="mfa-factor"
            name="factorId"
            defaultValue={factors[0]?.id}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-navy-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
          >
            {factors.map((f) => (
              <option key={f.id} value={f.id}>
                {f.friendlyName}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <input type="hidden" name="factorId" value={factors[0]?.id ?? ""} />
      )}

      <div>
        <label
          htmlFor="challenge-code"
          className="mb-1.5 block text-sm font-medium text-navy-900"
        >
          6-digit verification code
        </label>
        <Input
          id="challenge-code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          placeholder="000000"
          required
          autoFocus
        />
      </div>

      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        <ShieldCheck className="h-4 w-4" />
        {pending ? "Verifying..." : "Verify & continue"}
      </Button>
    </form>
  );
}
