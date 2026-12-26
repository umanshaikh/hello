"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  KeyRound,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  enrollTotpMfaAction,
  unenrollTotpMfaAction,
  verifyTotpMfaAction,
  type MfaActionState,
  type MfaEnrollActionState,
  type MfaSecurityState,
} from "@/modules/auth/mfa-actions";

const INIT_ENROLL: MfaEnrollActionState = { status: "idle" };
const INIT_ACTION: MfaActionState = { status: "idle" };

function Notice({
  status,
  message,
}: {
  status: "idle" | "success" | "enrolled" | "error";
  message?: string;
}) {
  if (!message || status === "idle") return null;
  const isErr = status === "error";
  return (
    <div
      role="alert"
      className={
        isErr
          ? "flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          : "flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
      }
    >
      {isErr ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
}

export function MfaManager({
  state,
  isPrivileged = false,
}: {
  state: MfaSecurityState;
  isPrivileged?: boolean;
}) {
  const [enrollState, enrollAction, enrolling] = useActionState(
    enrollTotpMfaAction,
    INIT_ENROLL,
  );
  const [verifyState, verifyAction, verifying] = useActionState(
    verifyTotpMfaAction,
    INIT_ACTION,
  );
  const [unenrollState, unenrollAction, unenrolling] = useActionState(
    unenrollTotpMfaAction,
    INIT_ACTION,
  );
  const [copied, setCopied] = useState(false);

  async function handleCopySecret(secret: string) {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (!state.configured || !state.signedIn) {
    return (
      <div id="mfa" className="space-y-2 text-sm text-slate-600">
        <p>
          {state.configured
            ? "Sign in to enroll or manage authenticator-app MFA (TOTP)."
            : "Connect Supabase environment variables in apps/web/.env.local to enable live TOTP MFA enrollment."}
        </p>
      </div>
    );
  }

  const verifiedCount = state.verifiedFactors.length;
  const needsStepUp = state.aal !== "aal2" && state.nextAal === "aal2";

  return (
    <div id="mfa" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <ShieldCheck className="h-4 w-4 text-brand-600" />
          <span>Session assurance:</span>
          <Badge variant={state.aal === "aal2" ? "verified" : "warning"}>
            {state.aal.toUpperCase()}
          </Badge>
          <span className="text-xs text-slate-500">
            · {verifiedCount} verified factor{verifiedCount === 1 ? "" : "s"}
          </span>
        </div>
        {needsStepUp ? (
          <Link
            href="/mfa-challenge"
            className={buttonVariants({ size: "sm" })}
          >
            Verify current session (AAL2)
          </Link>
        ) : null}
      </div>

      <Notice status={verifyState.status} message={verifyState.message} />
      <Notice status={unenrollState.status} message={unenrollState.message} />

      {/* Existing verified factors */}
      {state.verifiedFactors.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Verified authenticator apps
          </h3>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {state.verifiedFactors.map((factor) => {
              const cannotRemove =
                state.aal !== "aal2" || (isPrivileged && verifiedCount <= 1);
              return (
                <li
                  key={factor.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-navy-900">{factor.friendlyName}</p>
                    <p className="text-xs text-slate-500">
                      ID: <code>{factor.id.slice(0, 8)}…</code> · Added{" "}
                      {new Date(factor.createdAt).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                  <form action={unenrollAction}>
                    <input type="hidden" name="factorId" value={factor.id} />
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      disabled={unenrolling || cannotRemove}
                      title={
                        state.aal !== "aal2"
                          ? "Verify your session with MFA (AAL2) before removing a factor."
                          : isPrivileged && verifiedCount <= 1
                            ? "Enroll a backup authenticator before removing your only factor."
                            : "Remove this authenticator factor"
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </form>
                </li>
              );
            })}
          </ul>
          {isPrivileged && verifiedCount <= 1 ? (
            <p className="text-xs text-amber-800">
              Admin/moderator accounts must keep at least one verified MFA factor.
              Add a backup device before removing this factor.
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Enroll a new TOTP factor */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-navy-900">
          <KeyRound className="h-4 w-4 text-brand-600" />
          Add authenticator app (TOTP)
        </div>
        <p className="text-xs leading-relaxed text-slate-600">
          Works with Google Authenticator, 1Password, Authy, or Apple Passwords.
          Supabase Auth does not provide built-in end-user recovery codes, so we
          recommend enrolling a <strong>second backup authenticator</strong>.
        </p>

        <Notice status={enrollState.status} message={enrollState.message} />

        {enrollState.status !== "enrolled" ? (
          <form action={enrollAction} className="flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1">
              <label
                htmlFor="mfa-device-label"
                className="mb-1 block text-xs font-medium text-navy-900"
              >
                Device label
              </label>
              <Input
                id="mfa-device-label"
                name="friendlyName"
                placeholder="e.g. Primary Phone"
                defaultValue={verifiedCount === 0 ? "Primary Authenticator" : "Backup Authenticator"}
                maxLength={50}
                required
              />
            </div>
            <Button type="submit" size="sm" disabled={enrolling}>
              {enrolling ? "Generating QR..." : "Set up TOTP"}
            </Button>
          </form>
        ) : (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              {enrollState.qrCode ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={enrollState.qrCode}
                  alt="TOTP authenticator QR code"
                  width={160}
                  height={160}
                  className="h-40 w-40 rounded-lg border border-slate-200 bg-white p-2"
                />
              ) : null}
              <div className="space-y-2 text-xs text-slate-600">
                <p className="font-medium text-navy-900">
                  Device: {enrollState.friendlyName}
                </p>
                <p>1. Scan this QR code in your authenticator app.</p>
                {enrollState.secret ? (
                  <div className="space-y-1">
                    <p>Or enter the setup key manually:</p>
                    <div className="flex items-center gap-2">
                      <code className="break-all rounded bg-slate-100 px-2 py-1 text-[11px] font-mono text-navy-900">
                        {enrollState.secret}
                      </code>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCopySecret(enrollState.secret!)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copied ? "Copied" : "Copy"}
                      </Button>
                    </div>
                  </div>
                ) : null}
                <p>2. Enter the 6-digit code shown to complete verification.</p>
              </div>
            </div>

            <form action={verifyAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="factorId" value={enrollState.factorId} />
              <div className="w-40">
                <label
                  htmlFor="mfa-verify-code"
                  className="mb-1 block text-xs font-medium text-navy-900"
                >
                  6-digit code
                </label>
                <Input
                  id="mfa-verify-code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="123456"
                  required
                />
              </div>
              <Button type="submit" size="sm" disabled={verifying}>
                {verifying ? "Verifying..." : "Verify & activate"}
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
