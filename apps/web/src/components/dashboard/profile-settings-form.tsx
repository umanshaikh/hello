"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { updateProfileAction, type AuthActionState } from "@/modules/auth/actions";

const INITIAL: AuthActionState = { status: "idle" };

export function ProfileSettingsForm({
  initialDisplayName,
  initialBio,
  initialCountryCode,
}: {
  initialDisplayName: string;
  initialBio: string;
  initialCountryCode: string;
}) {
  const [state, action, pending] = useActionState(updateProfileAction, INITIAL);

  return (
    <form action={action} className="space-y-4">
      {state.status !== "idle" && state.message ? (
        <div
          role="alert"
          className={
            state.status === "error"
              ? "flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
              : "flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pf-name" className="mb-1.5 block text-sm font-medium text-navy-900">
            Display name
          </label>
          <Input id="pf-name" name="displayName" defaultValue={initialDisplayName} required />
        </div>
        <div>
          <label htmlFor="pf-country" className="mb-1.5 block text-sm font-medium text-navy-900">
            Country code (ISO-2)
          </label>
          <Input id="pf-country" name="countryCode" maxLength={2} defaultValue={initialCountryCode} placeholder="US" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pf-bio" className="mb-1.5 block text-sm font-medium text-navy-900">
            Bio
          </label>
          <Textarea id="pf-bio" name="bio" defaultValue={initialBio} placeholder="Brief founder or operator background." />
        </div>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving..." : "Save Profile"}
      </Button>
    </form>
  );
}
