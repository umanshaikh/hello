import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MfaManager } from "@/components/auth/mfa-manager";
import { getMfaSecurityState } from "@/modules/auth/mfa-actions";

export const metadata = { title: "Admin — Settings" };

export default async function AdminSettingsPage() {
  const mfaState = await getMfaSecurityState();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Platform Settings &amp; Guardrails</h1>
        <p className="mt-1 text-sm text-slate-600">
          Security posture summary and monetization policy switches (configured via environment &amp; DB).
        </p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Administrator MFA (TOTP)</CardTitle></CardHeader>
        <CardContent>
          <MfaManager state={mfaState} isPrivileged />
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Security enforcement</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-600">
            <p>• Admin &amp; Moderator MFA: <strong>Mandatory (AAL2)</strong></p>
            <p>• Sensitive Financial Actions MFA: <strong>Mandatory (AAL2)</strong></p>
            <p>• Verification Badge Sales: <strong>Prohibited by policy</strong></p>
            <p>• In-house Escrow Custody: <strong>Disabled / Not implemented</strong></p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Monetization &amp; AI</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-600">
            <p>• Launch Mode: <strong>Free Beta</strong></p>
            <p>• Configurable Plans Table: <code>subscription_plans</code></p>
            <p>• AI Valuations: <strong>Estimates only (never verified facts)</strong></p>
            <p>• Revenue Connectors: <strong>Stripe &amp; Razorpay (read-only)</strong></p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
