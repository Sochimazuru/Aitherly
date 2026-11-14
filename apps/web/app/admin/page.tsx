import { admin, adminTx, contributionMargin } from "@aitherly/core";
import { env } from "@aitherly/config";
import { Badge, Card, CardHeader, KeyValue, PageHeader, Section } from "@/components/ui";
import { adminPage } from "@/lib/server/admin";

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (m: number | null) => (m === null ? "–" : `${Math.round(m * 100)}%`);

export default async function AdminOverview() {
  const a = await adminPage();
  const d = await adminTx(a, "view", "overview", async (tx) => ({ o: await admin.overview(tx), m: await admin.margin(tx, 30), an: await admin.analytics(tx, 30) }));
  const rows = contributionMargin(d.m);
  const tot = rows.reduce((s, r) => ({ rev: s.rev + r.revenueUsd, cost: s.cost + r.costUsd }), { rev: 0, cost: 0 });
  const overall = tot.rev > 0 ? (tot.rev - tot.cost) / tot.rev : null;
  const f = d.an.funnel ?? {};
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Overview" description={`Last 30 days. Environment: ${env().AITHERLY_ENV}. Margin uses $${env().AI_CREDIT_NET_USD} net revenue per credit.`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4"><KeyValue label="Users" value={d.o.users} hint={`${d.o.users_7d} new in 7 days · ${d.o.users_verified} verified`} /></Card>
        <Card className="p-4"><KeyValue label="Workspaces" value={d.o.workspaces} hint={`${d.o.paid_subscriptions} paid · ${d.o.past_due} past due`} /></Card>
        <Card className="p-4"><KeyValue label="AI cost" value={usd(Number(d.o.ai_cost_usd_micros_30d) / 1e6)} hint={`${d.o.ai_calls_30d} real model calls · ${d.o.credits_charged_30d} credits charged`} /></Card>
        <Card className="p-4"><KeyValue label="Contribution margin" value={<span className={overall !== null && overall < 0.7 ? "text-ember" : undefined}>{pct(overall)}</span>} hint="Target 70% · platform-key AI only" /></Card>
        <Card className="p-4"><KeyValue label="Payments" value={d.o.payments_30d?.count ?? 0} hint={`${((d.o.payments_30d?.amount_minor ?? 0) / 100).toLocaleString("en-US")} in major units`} /></Card>
        <Card className="p-4"><KeyValue label="New messages" value={d.o.contact_new} hint="Contact form" /></Card>
        <Card className="p-4"><KeyValue label="Deletion requests" value={d.o.deletion_pending} hint="Completed after 30 days" /></Card>
        <Card className="p-4"><KeyValue label="Page views" value={d.an.events?.page_view ?? 0} hint={`${d.an.events?.signup_completed ?? 0} sign-ups`} /></Card>
      </div>

      <Section title="Contribution margin by feature" description="Credits charged against provider cost, platform key only. Rows under 70% are flagged.">
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">Feature</th><th className="px-2 font-medium">Model</th><th className="px-2 text-right font-medium">Calls</th><th className="px-2 text-right font-medium">Credits</th><th className="px-2 text-right font-medium">Revenue</th><th className="px-2 text-right font-medium">AI cost</th><th className="px-4 text-right font-medium">Margin</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.length ? rows.map((r) => (
                <tr key={`${r.feature}-${r.model}`}><td className="px-4 py-2">{r.feature}</td><td className="px-2 mono">{r.model}</td><td className="px-2 text-right mono">{r.calls}</td><td className="px-2 text-right mono">{r.credits}</td><td className="px-2 text-right mono">{usd(r.revenueUsd)}</td><td className="px-2 text-right mono">{usd(r.costUsd)}</td>
                  <td className="px-4 text-right">{r.belowTarget ? <Badge tone="ember">{pct(r.margin)}</Badge> : <span className="mono">{pct(r.margin)}</span>}</td></tr>
              )) : <tr><td colSpan={7} className="px-4 py-4 text-muted">No real model usage in this period.</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Activation funnel" meta="Accounts created in the period" />
          <ul className="divide-y divide-line text-[13px]">
            {[["Signed up", f.signed_up], ["Verified email", f.verified], ["Finished onboarding", f.onboarded], ["Ran a first task", f.first_run], ["Paid", f.paid]].map(([k, v]) => <li key={k as string} className="flex justify-between px-4 py-2"><span className="text-ink-2">{k}</span><span className="mono">{v ?? 0}</span></li>)}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Top pages" meta="Anonymous page views" />
          <ul className="divide-y divide-line text-[13px]">
            {(d.an.top_pages ?? []).length ? d.an.top_pages.map((p: any) => <li key={p.path} className="flex justify-between px-4 py-2"><span className="truncate text-ink-2">{p.path}</span><span className="mono">{p.views}</span></li>)
              : <li className="px-4 py-3 text-muted">No page views yet.</li>}
          </ul>
        </Card>
      </div>
      <Card>
        <CardHeader title="Product events" meta="Counts in the period" />
        <div className="flex flex-wrap gap-2 p-4">{Object.entries(d.an.events ?? {}).map(([k, v]) => <Badge key={k} tone="neutral">{k}: {String(v)}</Badge>)}</div>
      </Card>
    </div>
  );
}
