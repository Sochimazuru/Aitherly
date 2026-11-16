import Link from "next/link";
import { PageTitle, Grid, Stat, Panel, DataTable, StatusPill, Breakdown, Note, fmt } from "@/components/admin/kit";
import { adminPage, adminRead } from "@/lib/server/admin";
import { evaluateAlerts } from "@/lib/server/admin-alerts";

export const metadata = { title: "Infrastructure health" };
export const dynamic = "force-dynamic";

export default async function Health() {
  const a = await adminPage("view");
  const started = Date.now();
  let h: Record<string, any> | null = null; let dbError: string | null = null;
  try { h = await adminRead(a, "health", (tx, api) => api.health(tx)); } catch { dbError = "The database did not answer this request."; }
  const dbMs = Date.now() - started;
  const sha = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.RENDER_GIT_COMMIT ?? null;
  const branch = process.env.VERCEL_GIT_COMMIT_REF ?? process.env.RENDER_GIT_BRANCH ?? null;
  const host = process.env.VERCEL ? `Vercel (${process.env.VERCEL_ENV ?? "?"})` : process.env.RENDER ? "Render" : "Self-hosted or local";
  if (!h) return (<><PageTitle title="Infrastructure health" /><div className="rounded-xl border border-ember/40 bg-ember/10 p-4 text-sm text-ember">{dbError}</div></>);
  const n = (v: unknown) => Number(v ?? 0);
  const alerts = evaluateAlerts(h);
  const lastJob = h.last_job_finished ? (Date.now() - new Date(h.last_job_finished).getTime()) / 60000 : null;
  return (
    <>
      <PageTitle title="Infrastructure health" description="What the platform can observe about itself from the database. Hosting dashboards (Vercel, Render) are not connected, so their uptime and request metrics are not shown here." />
      <Grid>
        <Stat label="Database" value="Connected" hint={`Answered in ${dbMs} ms · ${(n(h.storage?.db_bytes) / 1e6).toFixed(1)} MB`} />
        <Stat label="Worker activity" value={n(h.worker_leases) > 0 ? "Working" : lastJob != null && lastJob < 30 ? "Recently active" : "Idle or not seen"} hint={lastJob == null ? "No job has finished yet" : `Last job finished ${fmt.dateTime(h.last_job_finished)}`} tone={n(h.jobs_waiting_10m) > 0 ? "warn" : undefined} />
        <Stat label="Job queue" value={fmt.int(h.jobs?.ready)} hint={`${fmt.int(h.jobs_waiting_10m)} waiting over 10 min · ${fmt.int(h.jobs?.active)} running`} tone={n(h.jobs_waiting_10m) > 0 ? "warn" : undefined} />
        <Stat label="Runs failed (24h)" value={`${fmt.int(h.runs_24h?.failed)} / ${fmt.int(h.runs_24h?.total)}`} hint={`${fmt.int(h.runs_stuck)} stuck past their lease`} tone={n(h.runs_stuck) > 0 ? "warn" : undefined} />
      </Grid>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
        <Panel title="This deployment">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
            <dt className="text-muted-foreground">Host</dt><dd>{host}</dd>
            <dt className="text-muted-foreground">Commit</dt><dd className="font-mono text-xs">{sha ? sha.slice(0, 7) : "Not reported"}</dd>
            <dt className="text-muted-foreground">Branch</dt><dd>{branch ?? "Not reported"}</dd>
            <dt className="text-muted-foreground">Database time</dt><dd>{fmt.dateTime(h.db_time)}</dd>
          </dl>
        </Panel>
        <Panel title="Background work">
          <dl className="grid grid-cols-2 gap-y-2 text-[13px]">
            <dt className="text-muted-foreground">Event outbox pending</dt><dd className="text-right tabular-nums">{fmt.int(h.outbox_pending)}{n(h.outbox_oldest_s) > 300 ? ` (oldest ${Math.round(n(h.outbox_oldest_s) / 60)} min)` : ""}</dd>
            <dt className="text-muted-foreground">Outbox with errors</dt><dd className={n(h.outbox_erroring) ? "text-right tabular-nums text-ember" : "text-right tabular-nums"}>{fmt.int(h.outbox_erroring)}</dd>
            <dt className="text-muted-foreground">Model steps failed (24h)</dt><dd className="text-right tabular-nums">{fmt.int(h.model_steps_24h?.failed)} / {fmt.int(h.model_steps_24h?.total)}</dd>
            <dt className="text-muted-foreground">Last real model call</dt><dd className="text-right">{fmt.dateTime(h.last_real_model_call)}</dd>
            <dt className="text-muted-foreground">Webhooks stuck</dt><dd className={n(h.webhooks_stale) ? "text-right tabular-nums text-ember" : "text-right tabular-nums"}>{fmt.int(h.webhooks_stale)}</dd>
            <dt className="text-muted-foreground">Last webhook</dt><dd className="text-right">{fmt.dateTime(h.last_webhook)}</dd>
          </dl>
        </Panel>
        <Panel title="Email (24h)"><Breakdown items={Object.entries(h.email ?? {}).map(([k, v]) => [k, n(v)] as [string, number])} empty="No email sent in 24 hours." /></Panel>
      </div>
      <div className="overflow-hidden rounded-xl border"><Panel title="Failed jobs (24h)" flush>
        <DataTable rows={h.jobs_failed_24h ?? []} minWidth={560} rowKey={(j: any) => j.kind} empty="No failed background jobs in the last 24 hours." columns={[
          { key: "k", label: "Job", render: (j: any) => <span className="font-mono text-xs">{j.kind}</span> },
          { key: "c", label: "Failures", align: "right", render: (j: any) => fmt.int(j.count) },
          { key: "e", label: "Last error", render: (j: any) => <span className="line-clamp-2 text-xs text-muted-foreground">{j.last_error ?? "–"}</span> },
        ]} />
      </Panel></div>
      <div className="overflow-hidden rounded-xl border"><Panel title="Operational alerts" action={<Link href="/admin/system/alerts" className="text-xs text-muted-foreground underline-offset-4 hover:underline">Configure</Link>} flush>
        <DataTable rows={alerts} minWidth={560} rowKey={(x) => x.key} columns={[
          { key: "l", label: "Check", render: (x) => x.label },
          { key: "s", label: "State", render: (x) => (!x.enabled ? <StatusPill status="off" /> : x.firing ? <StatusPill status="failed" /> : <StatusPill status={x.value == null ? "no data" : "ok"} />) },
          { key: "d", label: "Now", render: (x) => <Link href={x.href} className="text-xs text-muted-foreground hover:underline">{x.detail}</Link> },
        ]} />
      </Panel></div>
      <Note>Uptime, request error rates and latency at the edge live in the Vercel and Render dashboards; they are not invented here. Connecting them needs an API token stored on the server.</Note>
    </>
  );
}
