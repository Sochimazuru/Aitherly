"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MagnifyingGlass, Sparkle } from "@phosphor-icons/react";
import { Button, Dialog, Field, Select, Textarea, Toggle, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";


interface Row {
  id: string; name: string; category: string; categoryLabel: string; relevance: string; tier: string; credits: number; description: string;
  capabilities: string[]; workflow: string[]; existingAgent: string | null; origin: string; upstreamName: string | null; upstreamPath: string | null;
  derivedFrom: string[] | null; enabled: boolean; presets: string[];
}
const RELEVANCE: Record<string, string> = { core: "Founder essentials", supporting: "Supporting", optional: "Optional", technical: "Technical", niche: "Specialised" };
const AGENT_NAME: Record<string, string> = { "agents.analyst": "Analyst", "agents.copywriter": "Copywriter", "agents.planner": "Planner", "founder.strategy": "Business Strategist", "founder.validation": "Idea Validator", "growth.landing_writer": "Landing Page Copywriter", "growth.outreach_writer": "Outreach Writer", "design.screen_generator": "Product Designer" };
const PAGE = 9;

export function SpecialistDirectory({ ws, rows: initial, categories, canManage, canRun, projects, attribution }: {
  ws: string; rows: Row[]; categories: Record<string, string>; canManage: boolean; canRun: boolean; projects: { id: string; name: string }[];
  attribution: { repository: string; commit: string; license: string };
}) {
  const [rows, setRows] = useState(initial);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [scope, setScope] = useState<"founder" | "all">("founder");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [detail, setDetail] = useState<Row | null>(null);
  const [ask, setAsk] = useState<Row | null>(null);
  const toast = useToast();

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => (cat === "all" || r.category === cat)
      && (scope === "all" || t || ["core", "supporting"].includes(r.relevance))
      && (!t || `${r.name} ${r.description} ${r.capabilities.join(" ")} ${r.categoryLabel}`.toLowerCase().includes(t)));
  }, [rows, q, cat, scope]);
  const groups = useMemo(() => {
    const g = new Map<string, Row[]>();
    for (const r of filtered.sort((a, b) => (a.relevance === "core" ? 0 : 1) - (b.relevance === "core" ? 0 : 1) || a.name.localeCompare(b.name))) g.set(r.category, [...(g.get(r.category) ?? []), r]);
    return [...g.entries()].sort((a, b) => b[1].filter((x) => x.relevance === "core").length - a[1].filter((x) => x.relevance === "core").length);
  }, [filtered]);
  const counts = useMemo(() => Object.fromEntries(Object.keys(categories).map((k) => [k, rows.filter((r) => r.category === k).length])), [rows, categories]);

  async function toggle(r: Row, enabled: boolean) {
    setRows((x) => x.map((y) => (y.id === r.id ? { ...y, enabled } : y)));
    try { await api(`/api/v1/w/${ws}/agents/specialists`, { method: "PATCH", body: { id: r.id, enabled } }); }
    catch (e) { setRows((x) => x.map((y) => (y.id === r.id ? { ...y, enabled: !enabled } : y))); toast({ tone: "error", text: (e as Error).message }); }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:flex-row sm:items-center">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-line-strong bg-paper px-3">
          <MagnifyingGlass size={16} className="shrink-0 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by role, skill or task (for example pricing, SEO, interviews)" aria-label="Search specialists" className="h-9 min-w-0 flex-1 bg-transparent text-[14px] outline-none" data-testid="specialist-search" />
        </label>
        <div className="flex shrink-0 items-center gap-2">
          <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category" data-testid="specialist-category">
            <option value="all">All categories</option>
            {Object.entries(categories).map(([k, l]) => <option key={k} value={k}>{l} ({counts[k] ?? 0})</option>)}
          </Select>
          <Select value={scope} onChange={(e) => setScope(e.target.value as "founder" | "all")} aria-label="Scope">
            <option value="founder">Founder essentials</option>
            <option value="all">Everything ({rows.length})</option>
          </Select>
        </div>
      </div>
      <p className="caption" data-testid="specialist-count">{filtered.length} specialist{filtered.length === 1 ? "" : "s"}{scope === "founder" && !q ? " shown (switch to Everything for technical and specialised roles)" : ""}. Each runs one focused task; credits shown are per task.</p>

      {groups.map(([key, list]) => {
        const all = open[key];
        return (
          <section key={key} className="flex flex-col gap-3" aria-labelledby={`cat-${key}`}>
            <div className="flex items-baseline justify-between gap-3"><h2 id={`cat-${key}`} className="text-[15px] font-semibold">{categories[key]}</h2><span className="caption">{list.length}</span></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {(all ? list : list.slice(0, PAGE)).map((r) => (
                <article key={r.id} className="card flex min-w-0 flex-col gap-2.5 p-4" data-testid={`specialist-${r.id}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h3 className="truncate text-[14.5px] font-semibold">{r.name}</h3>
                      <span className="caption">{RELEVANCE[r.relevance]} · {r.credits} credit{r.credits === 1 ? "" : "s"} per task</span>
                    </div>
                    {canManage && <Toggle checked={r.enabled} onChange={(v) => toggle(r, v)} label={`${r.enabled ? "Disable" : "Enable"} ${r.name}`} />}
                  </div>
                  <p className="line-clamp-2 text-[13px] text-ink-2">{r.description}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {r.capabilities.slice(0, 3).map((c) => <span key={c} className="max-w-full truncate rounded-full border border-line px-2 py-0.5 text-[11.5px] text-muted">{c}</span>)}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                    <span className="caption truncate">{r.existingAgent ? `Runs as ${AGENT_NAME[r.existingAgent] ?? r.existingAgent} in workflows` : r.presets.length ? `In ${r.presets[0]}${r.presets.length > 1 ? ` +${r.presets.length - 1}` : ""}` : "Available on request"}</span>
                    <div className="flex shrink-0 gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => setDetail(r)}>Details</Button>
                      {canRun && <Button size="sm" variant="secondary" onClick={() => setAsk(r)} disabled={!r.enabled} title={r.enabled ? undefined : "Enable this specialist first"}>Ask</Button>}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {list.length > PAGE && <button type="button" className="self-start text-[13px] text-muted underline-offset-4 hover:text-ink hover:underline" onClick={() => setOpen((o) => ({ ...o, [key]: !all }))}>{all ? "Show fewer" : `Show all ${list.length}`}</button>}
          </section>
        );
      })}
      {!groups.length && <p className="caption">No specialist matches. Try a broader word, or switch to Everything.</p>}

      <p className="caption">Specialist roles adapted from <a className="underline" href={attribution.repository} target="_blank" rel="noreferrer">agency-agents</a> ({attribution.license}, commit {attribution.commit}).</p>

      <Dialog open={!!detail} onClose={() => setDetail(null)} title={detail?.name ?? ""} description={detail ? `${detail.categoryLabel} · ${RELEVANCE[detail.relevance]} · ${detail.credits} credit${detail.credits === 1 ? "" : "s"} per task (${detail.tier} model)` : ""} wide>
        {detail && (
          <div className="flex flex-col gap-4 text-[13.5px]">
            <p className="text-ink-2">{detail.description}</p>
            <div className="flex flex-col gap-1.5"><span className="font-medium">What it does</span><ul className="list-disc pl-5 text-ink-2">{detail.capabilities.map((c) => <li key={c}>{c}</li>)}</ul></div>
            {detail.workflow.length > 0 && <div className="flex flex-col gap-1.5"><span className="font-medium">How it works</span><ol className="list-decimal pl-5 text-ink-2">{detail.workflow.map((c) => <li key={c}>{c}</li>)}</ol></div>}
            <div className="flex flex-col gap-1.5"><span className="font-medium">Where it is used</span><p className="text-ink-2">{detail.presets.length ? detail.presets.join(", ") : "Not in a preset workflow; ask it directly or add it to a workflow stage."}{detail.existingAgent ? ` In workflows this role is performed by the ${AGENT_NAME[detail.existingAgent] ?? detail.existingAgent}, which saves its results in its own module.` : ""}</p></div>
            <p className="caption">{detail.origin === "upstream" ? `Adapted from the upstream "${detail.upstreamName}" agent (${detail.upstreamPath}).` : `Aitherly role drawing on: ${(detail.derivedFrom ?? []).join(", ")}.`} It has no internet access; it works from your saved venture information.</p>
          </div>
        )}
      </Dialog>

      <AskDialog ws={ws} row={ask} projects={projects} onClose={() => setAsk(null)} />
    </div>
  );
}

function AskDialog({ ws, row, projects, onClose }: { ws: string; row: Row | null; projects: { id: string; name: string }[]; onClose: () => void }) {
  const [text, setText] = useState("");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function start() {
    if (!row) return;
    setBusy(true);
    try {
      const r = await api<{ threadId: string }>(`/api/v1/w/${ws}/threads`, { body: { title: `${row.name}: ${text}`.slice(0, 120), projectId: projectId || null, agent: "agents.team_router", text, mention: `specialist:${row.id}` }, idempotent: true });
      router.push(`/app/agents/threads/${r.threadId}`);
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); setBusy(false); }
  }
  return (
    <Dialog open={!!row} onClose={onClose} title={row ? `Ask the ${row.name}` : ""} description={row ? `Uses about ${row.credits} credit${row.credits === 1 ? "" : "s"}. The answer is saved on the venture.` : ""}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" celebrate="Let's make it happen!" onClick={start} loading={busy} disabled={text.trim().length < 3}><Sparkle size={15} />Ask</Button></>}>
      <div className="flex flex-col gap-4">
        {projects.length > 0 && <Field label="Venture"><Select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">No venture (general)</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>}
        <Field label="What do you need?"><Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={4} placeholder="Be specific: who it is for and what you will decide with the answer." className="min-h-24" /></Field>
      </div>
    </Dialog>
  );
}
