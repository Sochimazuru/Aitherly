import { PageTitle, Panel, DataTable, Grid, Stat, StatusPill, Note, fmt } from "@/components/admin/kit";
import { RangePicker } from "@/components/admin/range-picker";
import { BlueprintAdminActions } from "@/components/admin/blueprint-actions";
import { adminPage, adminRead, parseRange, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Blueprint operations" };

/** Aitherly Blueprint: jobs monitor, LLM cost ledger by stage / model / provider / day, cache-hit rate, credits and the abuse queue. */
export default async function BlueprintAdmin({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view");
  const sp = await searchParams; const r = parseRange(sp);
  const status = typeof sp.status === "string" && ["queued", "running", "delivered", "failed", "cached"].includes(sp.status) ? sp.status : null;
  const [o, jobs, abuse] = await adminRead(a, "blueprint", async (tx, api) => [await api.bpOverview(tx, r), await api.bpJobs(tx, status, 100), await api.bpAbuse(tx, "open")]);
  const n = (k: string) => Number(o.jobs?.[k] ?? 0);
  const credits = Object.entries(o.credits ?? {}) as [string, string][];
  return (
    <>
      <PageTitle title="Blueprint operations" description="Analysis jobs, the LLM-call ledger (every model call with the model and provider actually used), cache hits, blueprint credits and reports." actions={<RangePicker current={r.key} />} />
      <Grid>
        <Stat label="Jobs delivered" value={fmt.int(n("delivered") + n("cached"))} hint={`${fmt.int(n("failed"))} failed · ${fmt.int(n("queued") + n("running"))} in progress`} />
        <Stat label="Cache-hit rate" value={o.cache_hit_rate == null ? "–" : `${(Number(o.cache_hit_rate) * 100).toFixed(1)}%`} hint="Cached / (delivered + cached)" />
        <Stat label="Model spend" value={`$${Number(o.cost_usd ?? 0).toFixed(2)}`} hint={`Average per blueprint $${Number(o.avg_cost_per_blueprint ?? 0).toFixed(3)} (ceiling $0.50)`} />
        <Stat label="Open reports" value={fmt.int(o.open_abuse)} hint={`${fmt.int(o.library_items)} library blueprints published`} />
      </Grid>
      <Grid>
        <Stat label="Queue" value={`${fmt.int(o.queue_waiting)} waiting · ${fmt.int(o.queue_running)} running`} hint={o.oldest_waiting_min ? `Oldest has waited ${o.oldest_waiting_min} min — add a worker instance on Render if this keeps growing` : "Nothing waiting"} tone={Number(o.oldest_waiting_min ?? 0) > 15 ? "warn" : undefined} />
        <Stat label="Storage in use" value={o.storage_bytes == null ? "–" : `${(Number(o.storage_bytes) / 1048576).toFixed(0)} MB`} hint="Supabase Free: 1 GB in total (videos are deleted after analysis)" tone={Number(o.storage_bytes ?? 0) > 800 * 1048576 ? "warn" : undefined} />
        <Stat label="Upload traffic this month" value={`${(Number(o.upload_egress_month_bytes ?? 0) / 1073741824).toFixed(2)} GB`} hint="Worker downloads of uploads; Supabase Free: 5 GB egress a month (links do not count)" tone={Number(o.upload_egress_month_bytes ?? 0) > 4 * 1073741824 ? "warn" : undefined} />
      </Grid>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
        <Panel title="Cost by stage" flush><DataTable rows={Object.entries(o.cost_by_stage ?? {}) as [string, string][]} rowKey={([k]) => k} minWidth={260} empty="No calls in period."
          columns={[{ key: "s", label: "Stage", render: ([k]) => k }, { key: "c", label: "USD", align: "right", render: ([, v]) => `$${Number(v).toFixed(4)}` }]} /></Panel>
        <Panel title="Credits by reason" flush><DataTable rows={credits} rowKey={([k]) => k} minWidth={260} empty="No credit activity."
          columns={[{ key: "r", label: "Reason", render: ([k]) => k.replace("_", " ") }, { key: "d", label: "Credits", align: "right", render: ([, v]) => Number(v).toFixed(1) }]} /></Panel>
        <Panel title="Cost by day" flush><DataTable rows={(o.cost_by_day ?? []) as any[]} rowKey={(x) => String(x.on_date)} minWidth={260} empty="No calls in period."
          columns={[{ key: "d", label: "Day", render: (x) => String(x.on_date) }, { key: "n", label: "Calls", align: "right", render: (x) => fmt.int(x.calls) }, { key: "c", label: "USD", align: "right", render: (x) => `$${Number(x.cost).toFixed(4)}` }]} /></Panel>
      </div>
      <div className="overflow-hidden rounded-xl border"><Panel title="Models and routes" description="The model and upstream provider each call was actually served by, with latency and errors." flush>
        <DataTable rows={(o.cost_by_model ?? []) as any[]} rowKey={(x, i) => `${x.model}-${x.provider}-${x.stage}-${i}`} minWidth={760} empty="No calls in period." columns={[
          { key: "m", label: "Model", render: (x) => <span className="mono text-xs">{x.model}</span> }, { key: "p", label: "Provider", render: (x) => x.provider ?? "–" },
          { key: "s", label: "Stage", render: (x) => x.stage }, { key: "n", label: "Calls", align: "right", render: (x) => fmt.int(x.calls) },
          { key: "c", label: "USD", align: "right", render: (x) => `$${Number(x.cost).toFixed(4)}` }, { key: "l", label: "p50 / p95 ms", align: "right", render: (x) => `${fmt.int(x.p50_ms)} / ${fmt.int(x.p95_ms)}` },
          { key: "e", label: "Errors", align: "right", render: (x) => fmt.int(x.errors) }]} /></Panel></div>
      <div className="overflow-hidden rounded-xl border"><Panel title={`Jobs${status ? ` · ${status}` : ""}`} description="Newest 100. Filter with ?status=failed (or queued, running, delivered, cached)." flush>
        <DataTable rows={jobs as any[]} rowKey={(x) => x.id} minWidth={980} empty="No jobs." columns={[
          { key: "w", label: "When", render: (x) => fmt.dateTime(x.created_at) }, { key: "u", label: "User", render: (x) => <span className="text-xs">{x.email}<br /><span className="text-muted-foreground">{x.workspace}</span></span> },
          { key: "m", label: "Mode", render: (x) => x.mode }, { key: "s", label: "Status", render: (x) => <StatusPill status={x.status} /> }, { key: "st", label: "Stage", render: (x) => x.stage ?? "–" },
          { key: "a", label: "Tries", align: "right", render: (x) => x.attempts }, { key: "c", label: "USD", align: "right", render: (x) => `$${Number(x.cost_usd).toFixed(3)}` },
          { key: "cr", label: "Charge", render: (x) => `${Number(x.credits_charged)} · ${x.charge_source ?? "–"}` },
          { key: "e", label: "Error", render: (x) => <span className="text-xs text-muted-foreground">{x.error ?? ""}</span> }]} /></Panel></div>
      <div className="overflow-hidden rounded-xl border"><Panel title="Abuse and takedown queue" description="Respond within 48 hours (Acceptable Use Policy)." flush>
        <DataTable rows={abuse as any[]} rowKey={(x) => x.id} minWidth={760} empty="No open reports." columns={[
          { key: "w", label: "When", render: (x) => fmt.dateTime(x.created_at) }, { key: "s", label: "Subject", render: (x) => <span className="text-xs">{x.subject}</span> },
          { key: "e", label: "Reporter", render: (x) => <span className="text-xs">{x.reporter_email}</span> }, { key: "r", label: "Reason", render: (x) => <span className="text-xs text-muted-foreground">{x.reason}</span> }]} /></Panel></div>
      {a.permissions.has("adjust_credits") ? <BlueprintAdminActions abuse={(abuse as any[]).map((x) => ({ id: x.id, subject: x.subject }))} /> : <Note>Your admin role can view but not change Blueprint settings.</Note>}
    </>
  );
}
