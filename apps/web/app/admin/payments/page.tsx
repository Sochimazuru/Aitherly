import Link from "next/link";
import { PageTitle, Panel, DataTable, StatusPill, Grid, Stat, Breakdown, Note, Pager, fmt, withParams } from "@/components/admin/kit";
import { TrendBars } from "@/components/admin/charts";
import { RangePicker } from "@/components/admin/range-picker";
import { ExportLink } from "@/components/admin/actions";
import { adminPage, adminRead, pageParams, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Payments and revenue" };
const STATUSES = [["", "All"], ["success", "Successful"], ["initialized", "Pending"], ["failed", "Failed"], ["abandoned", "Abandoned"], ["refunded", "Refunded"], ["partially_refunded", "Partly refunded"]] as const;

export default async function Payments({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view_finance");
  const sp = await searchParams; const r = parseRange(sp);
  const status = sp1(sp.status), q = sp1(sp.q).slice(0, 100);
  const { page, limit, offset } = pageParams(sp, 50);
  const { m, rows } = await adminRead(a, "payments", async (tx, api) => ({ m: await api.paymentMetrics(tx, r), rows: await api.paymentList(tx, r, { status, q, limit, offset }) }));
  const bs = m.by_status ?? {}; const n = (v: unknown) => Number(v ?? 0);
  const ok = n(bs.success) + n(bs.refunded) + n(bs.partially_refunded), failed = n(bs.failed) + n(bs.abandoned), pending = n(bs.initialized);
  const gross = Object.entries(m.gross_by_currency ?? {}) as [string, number][];
  const refunded = Object.entries(m.refunded_minor ?? {}) as [string, number][];
  const fees = Object.entries(m.fees_by_currency ?? {}) as [string, number][];
  const wh = m.webhooks ?? {}; const disc = m.discrepancies ?? {};
  const discTotal = n(disc.success_unverified) + n(disc.success_without_grant) + n(disc.pending_over_24h);
  return (
    <>
      <PageTitle title="Payments and revenue" description={`Paystack transactions recorded by the backend. Active payment mode: ${m.mode}. A payment counts as successful only after the server verified it with the provider.`}
        actions={<><RangePicker current={r.key} />{a.permissions.has("export") && <ExportLink report="payments" params={{ range: r.key, from: sp1(sp.from), to: sp1(sp.to), status, q }} />}</>} />
      <Grid>
        <Stat label="Gross volume (catalogue USD)" value={fmt.usdCents(m.gross_usd_cents)} hint={gross.map(([k, v]) => `${fmt.minor(v, k.split(":")[0])} ${k.split(":")[1]}`).join(" · ") || "No successful payments"} />
        <Stat label="Successful" value={fmt.int(ok)} hint={`Success rate ${fmt.pct(ok, ok + failed)}`} />
        <Stat label="Failed or abandoned" value={fmt.int(failed)} tone={failed > ok && failed > 2 ? "warn" : undefined} hint={`${fmt.int(pending)} still pending`} />
        <Stat label="Refunds" value={fmt.int(m.refunds?.count)} hint={refunded.map(([c, v]) => fmt.minor(v, c)).join(" · ") || "None processed"} />
      </Grid>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
        <Panel title="Daily transactions" className="lg:col-span-2">
          {(m.series ?? []).length ? <TrendBars data={m.series} series={[{ key: "success", label: "Successful" }, { key: "failed", label: "Failed", color: "var(--ember)" }]} days={r.days} /> : <Note>No transactions in this period.</Note>}
        </Panel>
        <Panel title="Net collected" description="Successful minus refunds, before fees">
          <dl className="grid grid-cols-2 gap-y-2 text-[13px]">
            {gross.length ? gross.map(([k, v]) => { const cur = k.split(":")[0]; const ref = Number((m.refunded_minor ?? {})[cur] ?? 0); return [<dt key={`${k}t`} className="text-muted-foreground">{cur} · {k.split(":")[1]}</dt>, <dd key={`${k}d`} className="text-right tabular-nums">{fmt.minor(v - ref, cur)}</dd>]; }) : <dd className="col-span-2 text-muted-foreground">Nothing collected in this period.</dd>}
            {fees.map(([k, v]) => [<dt key={`${k}ft`} className="text-muted-foreground">Provider fees {k.split(":")[0]}</dt>, <dd key={`${k}fd`} className="text-right tabular-nums">{fmt.minor(v, k.split(":")[0])}</dd>])}
            <dt className="text-muted-foreground">Average transaction</dt><dd className="text-right tabular-nums">{ok ? fmt.usdCents(n(m.gross_usd_cents) / ok) : "–"}</dd>
          </dl>
        </Panel>
        <Panel title="Revenue by plan or pack"><Breakdown items={(m.by_plan ?? []).map((x: any) => [`${x.item} (${x.count})`, Number(x.usd_cents)] as [string, number])} format={(v) => fmt.usdCents(v)} empty="No successful payments." /></Panel>
        <Panel title="Payment methods"><Breakdown items={Object.entries(m.by_channel ?? {}).map(([k, v]) => [k, Number(v)] as [string, number])} empty="No successful payments." /></Panel>
        <Panel title="Paystack integration" description="Initialisations, verifications and webhooks">
          <dl className="grid grid-cols-2 gap-y-2 text-[13px]">
            <dt className="text-muted-foreground">Checkouts initialised</dt><dd className="text-right tabular-nums">{fmt.int(m.initialised)}</dd>
            <dt className="text-muted-foreground">Verified by server</dt><dd className="text-right tabular-nums">{fmt.int(m.verified)}</dd>
            <dt className="text-muted-foreground">Webhooks received</dt><dd className="text-right tabular-nums">{fmt.int(wh.received)}</dd>
            <dt className="text-muted-foreground">Webhooks unprocessed</dt><dd className={n(wh.stale_unprocessed) ? "text-right tabular-nums text-ember" : "text-right tabular-nums"}>{fmt.int(wh.unprocessed)}</dd>
            <dt className="text-muted-foreground">Reconciliation issues</dt><dd className={discTotal ? "text-right tabular-nums text-ember" : "text-right tabular-nums"}>{fmt.int(discTotal)}</dd>
          </dl>
          <Link href="/admin/system/webhooks" className="mt-3 inline-block text-xs text-muted-foreground underline-offset-4 hover:underline">Webhook log</Link>
        </Panel>
      </div>
      {discTotal > 0 && (
        <div className="rounded-xl border border-ember/40 bg-ember/5 p-4 text-[13px]">
          <p className="font-medium text-ember">Reconciliation needs a look</p>
          <ul className="mt-1 list-disc pl-5 text-foreground/85">
            {n(disc.success_unverified) > 0 && <li>{disc.success_unverified} successful payments without a server verification time.</li>}
            {n(disc.success_without_grant) > 0 && <li>{disc.success_without_grant} successful payments with no matching credit grant.</li>}
            {n(disc.pending_over_24h) > 0 && <li>{disc.pending_over_24h} checkouts still pending after 24 hours (usually abandoned).</li>}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Nothing is changed automatically. Open each transaction to see its verification trail.</p>
        </div>
      )}
      <form className="flex flex-wrap items-center gap-2" method="get">
        <input name="q" defaultValue={q} placeholder="Reference, email or workspace" aria-label="Search payments" className="h-8 w-64 rounded-md border bg-background px-2.5 text-xs" />
        <select name="status" defaultValue={status} aria-label="Status" className="h-8 rounded-md border bg-background px-2 text-xs">{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <input type="hidden" name="range" value={r.key} />
        <button type="submit" className="h-8 rounded-md border px-3 text-xs hover:bg-secondary">Apply</button>
      </form>
      <div className="overflow-hidden rounded-xl border"><Panel title="Transactions" flush>
        <DataTable rows={rows} rowKey={(p: any) => p.reference} minWidth={1060} columns={[
          { key: "r", label: "Reference", render: (p: any) => <Link className="font-mono text-xs hover:underline" href={`/admin/payments/${encodeURIComponent(p.reference)}`}>{p.reference}</Link> },
          { key: "c", label: "Customer", render: (p: any) => <span className="flex flex-col"><span>{p.workspace_name ?? "–"}</span><span className="text-xs text-muted-foreground">{p.customer_email ?? ""}</span></span> },
          { key: "i", label: "For", render: (p: any) => `${p.kind} · ${p.item ?? "–"}` },
          { key: "a", label: "Amount", align: "right", render: (p: any) => <span className="flex flex-col"><span>{fmt.minor(p.amount_minor, p.currency)}</span>{p.price_currency && <span className="text-xs text-muted-foreground">{fmt.minor(p.price_amount_minor, p.price_currency)}</span>}</span> },
          { key: "m", label: "Method", render: (p: any) => p.channel ?? "–" },
          { key: "s", label: "Status", render: (p: any) => <span className="flex flex-wrap gap-1"><StatusPill status={p.status} />{p.mode !== "live" && <StatusPill status={p.mode} />}</span> },
          { key: "v", label: "Verified", render: (p: any) => (p.verified ? "Yes" : <span className="text-muted-foreground">No</span>) },
          { key: "d", label: "Date", render: (p: any) => fmt.dateTime(p.created_at) },
        ]} />
        <Pager page={page} total={Number(rows[0]?.total ?? 0)} size={limit} href={(p) => withParams("/admin/payments", sp, { page: p })} />
      </Panel></div>
      <Note>Refunds are processed only through the existing refund flow with explicit confirmation; analytics never refunds or replays a payment. Duplicate webhook deliveries are rejected on arrival by event ID and are not stored, so they cannot be counted here.</Note>
    </>
  );
}
