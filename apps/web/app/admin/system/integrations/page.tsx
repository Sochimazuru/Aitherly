import { env } from "@aitherly/config";
import { paymentReadiness } from "@aitherly/core";
import { PageTitle, Panel, DataTable, StatusPill, Note, fmt } from "@/components/admin/kit";
import { adminPage, adminRead } from "@/lib/server/admin";
import { serviceFacts } from "@/lib/server/site-facts";

export const metadata = { title: "Integrations" };

export default async function Integrations() {
  const a = await adminPage("view");
  const i = await adminRead(a, "integrations", (tx, api) => api.integrations(tx));
  const e = env(); const f = serviceFacts();
  const ready = await paymentReadiness.paymentReadiness();
  const set = (v: unknown) => (v ? "Configured" : "Not set");
  const rows = [
    { name: "Paystack", what: "Card and bank payments", state: e.PAYMENTS_PROVIDER === "paystack" ? (f.payments === "live" ? "live" : "test") : "off",
      detail: `Mode ${e.PAYSTACK_MODE ?? "–"} · live approved ${e.PAYMENTS_LIVE_APPROVED ? "yes" : "no"} · secret key ${set(e.PAYSTACK_MODE === "live" ? e.PAYSTACK_SECRET_KEY : e.PAYSTACK_TEST_SECRET_KEY)} · webhook secret ${set(e.PAYSTACK_WEBHOOK_SECRET || e.PAYSTACK_SECRET_KEY)} · currency ${e.PAYSTACK_CURRENCY ?? "–"} · ${i.approved_prices} approved prices` },
    { name: "OpenRouter", what: "AI models (platform key)", state: e.AITHERLY_PROVIDER_MODE === "live" ? (e.OPENROUTER_API_KEY ? "connected" : "missing key") : "mock", detail: `Provider mode ${e.AITHERLY_PROVIDER_MODE} · key ${set(e.OPENROUTER_API_KEY)}` },
    { name: "Resend", what: "Transactional email", state: e.EMAIL_PROVIDER === "resend" ? (e.RESEND_API_KEY ? "connected" : "missing key") : "off", detail: `Provider ${e.EMAIL_PROVIDER} · from ${e.EMAIL_FROM ?? "–"}` },
    { name: "Google sign-in", what: "OAuth", state: e.GOOGLE_CLIENT_ID ? "connected" : "off", detail: `Client ID ${set(e.GOOGLE_CLIENT_ID)} · secret ${set(e.GOOGLE_CLIENT_SECRET)}` },
    { name: "GitHub sign-in", what: "OAuth", state: e.GITHUB_CLIENT_ID ? "connected" : "off", detail: `Client ID ${set(e.GITHUB_CLIENT_ID)} · secret ${set(e.GITHUB_CLIENT_SECRET)}` },
    { name: "Exchange rates", what: "USD price to charge currency", state: e.FX_PROVIDER ? "connected" : "off", detail: `Provider ${e.FX_PROVIDER ?? "–"} · refresh every ${e.FX_REFRESH_MINUTES ?? "–"} min` },
    { name: "Published sites host", what: "Customer landing pages", state: e.SITE_HOST_URL ? "connected" : "off", detail: e.SITE_HOST_URL ?? "Not set" },
    { name: "Postgres (Supabase)", what: "Primary database", state: "connected", detail: `TLS CA ${set(e.DATABASE_SSL_CA || e.DATABASE_SSL_CA_FILE)} · pool ${e.DATABASE_POOL_MAX ?? "default"}` },
    { name: "Vercel and Render APIs", what: "Deployment telemetry", state: "off", detail: "Not connected: no hosting API token is stored on the server" },
  ];
  const email = Object.entries(i.email_providers ?? {}) as [string, any][];
  const pay = Object.entries(i.payment_providers ?? {}) as [string, any][];
  return (
    <>
      <PageTitle title="Integrations" description="Connection state of every third-party service, read from this service's server configuration. Secrets are reported only as configured or not set." />
      <div className="overflow-hidden rounded-xl border"><Panel flush>
        <DataTable rows={rows} rowKey={(r) => r.name} minWidth={820} columns={[
          { key: "n", label: "Service", render: (r) => <span className="flex flex-col"><span className="font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.what}</span></span> },
          { key: "s", label: "State", render: (r) => <StatusPill status={r.state} /> },
          { key: "d", label: "Configuration", render: (r) => <span className="text-xs text-muted-foreground">{r.detail}</span> },
        ]} />
      </Panel></div>
      <div className="overflow-hidden rounded-xl border" data-testid="payment-readiness"><Panel title={`Payment readiness · ${ready.environment} · ${ready.mode} · ${ready.ok ? "ready" : "NOT READY: checkout is paused"}`} flush>
        <DataTable rows={ready.checks} rowKey={(c) => c.id} minWidth={560} columns={[
          { key: "c", label: "Check", render: (c) => <span className="mono text-xs">{c.id}</span> },
          { key: "s", label: "State", render: (c) => <StatusPill status={c.ok ? "ok" : "failed"} /> },
          { key: "d", label: "Detail", render: (c) => <span className="text-xs text-muted-foreground">{c.detail}</span> },
        ]} />
      </Panel></div>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-2">
        <Panel title="Email delivery (30 days)" flush>
          <DataTable rows={email} minWidth={360} rowKey={([k]) => k} empty="No email in 30 days." columns={[
            { key: "p", label: "Provider", render: ([k]) => k },
            { key: "s", label: "Sent", align: "right", render: ([, v]) => fmt.int(v.sent) },
            { key: "f", label: "Failed", align: "right", render: ([, v]) => <span className={Number(v.failed) ? "text-ember" : undefined}>{fmt.int(v.failed)}</span> },
            { key: "l", label: "Last", render: ([, v]) => fmt.dateTime(v.last) },
          ]} />
        </Panel>
        <Panel title="Payment providers seen" flush>
          <DataTable rows={pay} minWidth={360} rowKey={([k]) => k} empty="No payments recorded yet." columns={[
            { key: "p", label: "Provider · mode", render: ([k]) => k.replace(":", " · ") },
            { key: "n", label: "Payments", align: "right", render: ([, v]) => fmt.int(v.payments) },
            { key: "l", label: "Last", render: ([, v]) => fmt.dateTime(v.last) },
          ]} />
        </Panel>
      </div>
      <Note>The worker service has its own environment on Render. This page reflects the web service's configuration.</Note>
    </>
  );
}
