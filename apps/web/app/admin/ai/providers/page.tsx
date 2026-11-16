import { env } from "@aitherly/config";
import { PageTitle, Panel, DataTable, Grid, Stat, StatusPill, Note, fmt } from "@/components/admin/kit";
import { ConnectionTest } from "@/components/admin/actions";
import { adminPage, adminRead } from "@/lib/server/admin";

export const metadata = { title: "Model providers" };

export default async function Providers() {
  const a = await adminPage("view");
  const r = { from: new Date(Date.now() - 30 * 864e5), to: new Date() };
  const { ai, integ, h } = await adminRead(a, "ai_providers", async (tx, api) => ({ ai: await api.ai(tx, r), integ: await api.integrations(tx), h: await api.health(tx) }));
  const e = env();
  const live = e.AITHERLY_PROVIDER_MODE === "live";
  const byProvider = Object.entries(ai.steps?.by_provider ?? {}) as [string, any][];
  const byok = Object.entries(integ.byok ?? {}) as [string, number][];
  return (
    <>
      <PageTitle title="Model providers" description="The AI gateway routes every model call on the server. Keys are never sent to the browser; this page shows only whether they are configured." />
      <Grid>
        <Stat label="Platform provider" value={live ? "OpenRouter" : "Offline mock"} hint={`AITHERLY_PROVIDER_MODE=${e.AITHERLY_PROVIDER_MODE}`} />
        <Stat label="Platform key" value={e.OPENROUTER_API_KEY ? "Configured" : "Not set"} tone={live && !e.OPENROUTER_API_KEY ? "warn" : undefined} hint="OPENROUTER_API_KEY on this service" />
        <Stat label="Model calls (30 days)" value={fmt.int(ai.totals?.calls)} hint={`${fmt.int(ai.totals?.mock_calls)} offline mock · ${fmt.int(ai.totals?.byok_calls)} with customer keys`} />
        <Stat label="Last real model call" value={h.last_real_model_call ? fmt.dateTime(h.last_real_model_call) : "None yet"} />
      </Grid>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-2">
        <Panel title="Configuration" description="Server-side values; secrets shown only as configured or not">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
            <dt className="text-muted-foreground">Gateway</dt><dd>{e.AI_PROVIDER ?? "openrouter"} · {e.OPENROUTER_API_BASE ?? "default endpoint"}</dd>
            <dt className="text-muted-foreground">Fast model</dt><dd className="font-mono text-xs">{e.AI_MODEL_FAST ?? "default"}</dd>
            <dt className="text-muted-foreground">Standard model</dt><dd className="font-mono text-xs">{e.AI_MODEL_STANDARD ?? "default"}</dd>
            <dt className="text-muted-foreground">Deep model</dt><dd className="font-mono text-xs">{e.AI_MODEL_DEEP ?? "default"}</dd>
            <dt className="text-muted-foreground">Timeout · concurrency</dt><dd>{e.AI_TIMEOUT_MS ?? "–"} ms · {e.AI_MAX_CONCURRENCY ?? "–"}</dd>
            <dt className="text-muted-foreground">Spend limits</dt><dd>{`$${e.AI_WORKSPACE_DAILY_USD ?? "–"}/workspace/day · $${e.AI_PLATFORM_DAILY_USD ?? "–"}/day · $${e.AI_PLATFORM_MONTHLY_USD ?? "–"}/month`}</dd>
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">This page runs on the web service. Agent runs execute on the worker service, which needs the same AI variables in its own environment.</p>
        </Panel>
        <Panel title="Connection test" description="Reads the platform key's status from OpenRouter; no model call and no cost">
          <ConnectionTest />
        </Panel>
        <Panel title="Provider health (30 days)" description="Model steps by provider" flush>
          <DataTable rows={byProvider} minWidth={420} rowKey={([k]) => k} empty="No model steps recorded." columns={[
            { key: "p", label: "Provider", render: ([k]) => k },
            { key: "t", label: "Calls", align: "right", render: ([, v]) => fmt.int(v.total) },
            { key: "f", label: "Failed", align: "right", render: ([, v]) => <span className={Number(v.failed) ? "text-ember" : undefined}>{fmt.int(v.failed)} ({fmt.pct(Number(v.failed), Number(v.total))})</span> },
            { key: "l", label: "Avg latency", align: "right", render: ([, v]) => fmt.ms(v.avg_ms) },
          ]} />
          <p className="px-4 pb-3 text-xs text-muted-foreground">{fmt.int(ai.rate_limited_runs)} runs ended on a provider rate limit in this window.</p>
        </Panel>
        <Panel title="Customer keys (bring your own key)" flush>
          <DataTable rows={byok} minWidth={320} rowKey={([k]) => k} empty="No workspace has added its own provider key." columns={[
            { key: "p", label: "Provider", render: ([k]) => k.split(":")[0] },
            { key: "s", label: "Status", render: ([k]) => <StatusPill status={k.split(":")[1]} /> },
            { key: "n", label: "Workspaces", align: "right", render: ([, v]) => fmt.int(v) },
          ]} />
        </Panel>
        <Panel title="Models used (30 days)" flush className="lg:col-span-2">
          <DataTable rows={ai.by_model ?? []} minWidth={720} rowKey={(m: any) => `${m.provider}-${m.model}`} empty="No model usage." columns={[
            { key: "m", label: "Model", render: (m: any) => <span className="font-mono text-xs">{m.model}</span> },
            { key: "p", label: "Provider", render: (m: any) => `${m.provider}${m.served_provider ? ` → ${m.served_provider}` : ""}${m.mock ? " (mock)" : ""}` },
            { key: "c", label: "Calls", align: "right", render: (m: any) => fmt.int(m.calls) },
            { key: "i", label: "Tokens in", align: "right", render: (m: any) => fmt.int(m.tokens_in) },
            { key: "o", label: "Tokens out", align: "right", render: (m: any) => fmt.int(m.tokens_out) },
            { key: "$", label: "Cost", align: "right", render: (m: any) => fmt.usdMicros(m.cost_usd_micros) },
          ]} />
        </Panel>
      </div>
      <Note>Aitherly reaches models through OpenRouter, including OpenAI models. There is no direct OpenAI key in this architecture; OpenAI usage appears as OpenRouter calls with an openai/… model name.</Note>
    </>
  );
}
