import Link from "next/link";
import { PageTitle, Panel, DataTable, StatusPill, Grid, Stat, Note, fmt } from "@/components/admin/kit";
import { RangePicker } from "@/components/admin/range-picker";
import { ExportLink } from "@/components/admin/actions";
import { adminPage, adminRead, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Subscriptions" };
const FILTERS = [["", "All"], ["active", "Active"], ["trialing", "Trialing"], ["non_renewing", "Not renewing"], ["past_due", "Past due"], ["cancelled", "Cancelled"]] as const;

export default async function Subscriptions({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view_finance");
  const sp = await searchParams; const r = parseRange(sp); const status = sp1(sp.status);
  const { all, pc, k } = await adminRead(a, "subscriptions", async (tx, api) => ({ all: await api.subscriptions(tx, null, 1000), pc: await api.planChanges(tx, r), k: (await api.exec(tx, r)).period }));
  const real = all.filter((s: any) => s.provider !== "mock");
  const count = (st: string) => real.filter((s: any) => s.status === st).length;
  const active = count("active") + count("non_renewing");
  const churn = active + Number(k.cancellations) > 0 ? (Number(k.cancellations) / (active + Number(k.cancellations))) * 100 : null;
  const rows = all.filter((s: any) => !status || s.status === status);
  const soon = real.filter((s: any) => s.status === "active" && s.next_payment_at && new Date(s.next_payment_at).getTime() < Date.now() + 7 * 864e5).length;
  return (
    <>
      <PageTitle title="Subscriptions" description="Plan status from verified payment records. Simulated (mock) subscriptions from demo and test accounts are labelled and excluded from totals."
        actions={<><RangePicker current={r.key} />{a.permissions.has("export") && <ExportLink report="subscriptions" params={{ status }} />}</>} />
      <Grid>
        <Stat label="Active" value={fmt.int(active)} hint={`${fmt.int(count("non_renewing"))} set not to renew`} />
        <Stat label="Past due" value={fmt.int(count("past_due"))} tone={count("past_due") ? "warn" : undefined} hint="Renewal payment failed, in grace" />
        <Stat label="New in period" value={fmt.int(pc.new)} hint={`${fmt.int(pc.upgrades)} upgrades · ${fmt.int(pc.downgrades)} downgrades`} />
        <Stat label="Churn in period" value={churn == null ? "–" : `${churn.toFixed(1)}%`} hint={`${fmt.int(k.cancellations)} cancellations · ${fmt.int(count("trialing"))} trialing · ${fmt.int(soon)} renew within 7 days`} />
      </Grid>
      <div className="flex flex-wrap gap-1.5">{FILTERS.map(([v, l]) => <Link key={v} href={v ? `/admin/subscriptions?status=${v}` : "/admin/subscriptions"} className={status === v ? "rounded-full border border-spruce/40 bg-spruce/10 px-3 py-1 text-xs text-spruce" : "rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground"}>{l}</Link>)}</div>
      <div className="overflow-hidden rounded-xl border"><Panel flush>
        <DataTable rows={rows} rowKey={(s: any) => s.workspace_id} minWidth={1000} empty="No subscriptions with this status." columns={[
          { key: "w", label: "Workspace", render: (s: any) => <span className="flex flex-col"><span className="font-medium">{s.workspace_name}</span><span className="text-xs text-muted-foreground">{s.owner_email ?? "–"}</span></span> },
          { key: "p", label: "Plan", render: (s: any) => `${s.plan ?? "–"} · ${fmt.usdCents(s.price_cents)}` },
          { key: "s", label: "Status", render: (s: any) => <span className="flex gap-1"><StatusPill status={s.status} />{s.provider === "mock" && <StatusPill status="simulated" />}{s.mode === "test" && s.provider !== "mock" && <StatusPill status="test" />}</span> },
          { key: "per", label: "Current period", render: (s: any) => `${fmt.date(s.period_start)} – ${fmt.date(s.period_end)}` },
          { key: "n", label: "Next payment", render: (s: any) => fmt.date(s.next_payment_at) },
          { key: "f", label: "Failed payments", align: "right", render: (s: any) => <span className={Number(s.failed_payments) ? "text-ember" : undefined}>{fmt.int(s.failed_payments)}</span> },
          { key: "c", label: "Cancelled", render: (s: any) => fmt.date(s.cancelled_at) },
        ]} />
      </Panel></div>
      <Note>Entitlements change only when the server has verified a payment with Paystack (or the webhook confirms it). Cancelling keeps access to the end of the paid period.</Note>
    </>
  );
}
