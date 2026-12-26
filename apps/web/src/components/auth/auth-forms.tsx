"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  forgotPasswordAction,
  loginAction,
  registerAction,
  resetPasswordAction,
  type AuthActionState,
} from "@/modules/auth/actions";

const INITIAL_STATE: AuthActionState = { status: "idle" };

function StatusBanner({ state }: { state: AuthActionState }) {
  if (state.status === "idle" || !state.message) return null;
  const isError = state.status === "error";
  return (
    <div
      role="alert"
      className={
        isError
          ? "flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
          : "flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
      }
    >
      {isError ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <span>{state.message}</span>
    </div>
  );
}

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [state, action, pending] = useActionState(loginAction, INITIAL_STATE);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={nextPath ?? "/dashboard/seller"} />
      <StatusBanner state={state} />

      <div>
        <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-navy-900">
          Work or personal email
        </label>
        <Input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@company.com"
        />
        {state.fieldErrors?.email ? (
          <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.email}</p>
        ) : null}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label htmlFor="login-password" className="block text-sm font-medium text-navy-900">
            Password
          </label>
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-brand-600 hover:text-brand-700"
          >
            Forgot password?
          </Link>
        </div>
        <Input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="Enter your password"
        />
        {state.fieldErrors?.password ? (
          <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.password}</p>
        ) : null}
      </div>

      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        <Lock className="h-4 w-4" />
        {pending ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(registerAction, INITIAL_STATE);

  return (
    <form action={action} className="space-y-4">
      <StatusBanner state={state} />

      <div>
        <label htmlFor="reg-name" className="mb-1.5 block text-sm font-medium text-navy-900">
          Display name
        </label>
        <Input
          id="reg-name"
          name="displayName"
          type="text"
          autoComplete="name"
          required
          placeholder="Alex Rivera"
        />
        {state.fieldErrors?.displayName ? (
          <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.displayName}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="reg-email" className="mb-1.5 block text-sm font-medium text-navy-900">
          Email address
        </label>
        <Input
          id="reg-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="founder@startup.com"
        />
        {state.fieldErrors?.email ? (
          <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.email}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="reg-password" className="mb-1.5 block text-sm font-medium text-navy-900">
          Password
        </label>
        <Input
          id="reg-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          placeholder="Min 10 chars, upper, lower & number"
        />
        {state.fieldErrors?.password ? (
          <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.password}</p>
        ) : null}
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-navy-900">
          How do you plan to use the marketplace?
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {[
            { value: "both", label: "Both" },
            { value: "seller", label: "Sell" },
            { value: "buyer", label: "Buy" },
          ].map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-navy-900 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-700"
            >
              <input
                type="radio"
                name="accountIntent"
                value={option.value}
                defaultChecked={option.value === "both"}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex items-start gap-2.5 text-xs text-slate-600">
        <input
          type="checkbox"
          name="acceptTerms"
          required
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
        />
        <span>
          I agree to the marketplace Free Beta terms and understand that AI
          valuations are estimates only, not verified financial data.
        </span>
      </label>
      {state.fieldErrors?.acceptTerms ? (
        <p className="text-xs text-rose-600">{state.fieldErrors.acceptTerms}</p>
      ) : null}

      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? "Creating account..." : "Create free account"}
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(
    forgotPasswordAction,
    INITIAL_STATE,
  );

  return (
    <form action={action} className="space-y-4">
      <StatusBanner state={state} />
      <div>
        <label htmlFor="fp-email" className="mb-1.5 block text-sm font-medium text-navy-900">
          Email address
        </label>
        <Input
          id="fp-email"
          name="email"
          type="email"
          required
          placeholder="you@company.com"
        />
      </div>
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? "Sending link..." : "Send reset link"}
      </Button>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(
    resetPasswordAction,
    INITIAL_STATE,
  );

  return (
    <form action={action} className="space-y-4">
      <StatusBanner state={state} />
      <div>
        <label htmlFor="rp-password" className="mb-1.5 block text-sm font-medium text-navy-900">
          New password
        </label>
        <Input
          id="rp-password"
          name="password"
          type="password"
          required
          placeholder="Min 10 chars, upper, lower & number"
        />
        {state.fieldErrors?.password ? (
          <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.password}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="rp-confirm" className="mb-1.5 block text-sm font-medium text-navy-900">
          Confirm new password
        </label>
        <Input
          id="rp-confirm"
          name="confirmPassword"
          type="password"
          required
          placeholder="Repeat your new password"
        />
        {state.fieldErrors?.confirmPassword ? (
          <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.confirmPassword}</p>
        ) : null}
      </div>
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? "Updating..." : "Update password"}
      </Button>
    </form>
  );
}
