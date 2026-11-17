"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Rocket, ShieldCheck, Sparkle } from "@phosphor-icons/react";
import { Button, Field, Select, Textarea, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

interface PlanStep { key: string; kind: "specialist" | "agent"; title: string; task: string; credits: number; optional: boolean; active: boolean; reason?: string; ref: string }
interface Plan { presetId: string; name: string; stages: { id: string; title: string; goal: string; gate: boolean; deliverables: string[]; steps: PlanStep[] }[]; credits: { steps: number; overhead: number; total: number }; activeSteps: number }
interface PresetCard { id: string; name: string; summary: string; recommendedFor: string; recommended: boolean; stages: number; estimate: number }

export function WorkflowBuilder({ ws, presets, initialPresetId, initialPlan, projects, initialProject, addable, available, canRun }: {
  ws: string; presets: PresetCard[]; initialPresetId: string; initialPlan: Plan; projects: { id: string; name: string }[]; initialProject: string;
  addable: { id: string; name: string; category: string; credits: number }[]; available: number; canRun: boolean;
}) {
  const [presetId, setPresetId] = useState(initialPresetId);
  const [projectId, setProjectId] = useState(initialProject);
  const [disabled, setDisabled] = useState<string[]>([]);
  const [enabled, setEnabled] = useState<string[]>([]);
  const [added, setAdded] = useState<{ stageId: string; id: string }[]>([]);
  const [request, setRequest] = useState("");
  const [plan, setPlan] = useState<Plan>(initialPlan);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const router = useRouter();
  const toast = useToast();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const ctl = new AbortController();
    api<Plan>(`/api/v1/w/${ws}/agents/workflows/plan`, { body: { presetId, hasProject: !!projectId, disabled, enabled, added } })
      .then((p) => { if (!ctl.signal.aborted) setPlan(p); }).catch((e) => toast({ tone: "error", text: (e as Error).message }));
    return () => ctl.abort();
  }, [ws, presetId, projectId, disabled, enabled, added, toast]);

  const choose = (id: string) => { setPresetId(id); setDisabled([]); setEnabled([]); setAdded([]); };
  const flip = (st: PlanStep) => {
    const isAdded = added.some((x) => `s:${x.id}` === st.key);
    if (isAdded && st.active) { setAdded((a) => a.filter((x) => `s:${x.id}` !== st.key)); return; }
    if (st.optional) setEnabled((e) => (e.includes(st.key) ? e.filter((x) => x !== st.key) : [...e, st.key]));
    else setDisabled((d) => (d.includes(st.key) ? d.filter((x) => x !== st.key) : [...d, st.key]));
  };
  const short = plan.credits.total > available;

  async function start() {
    setBusy(true);
    try {
      const r = await api<{ runId: string }>(`/api/v1/w/${ws}/runs`, { body: { agent: "agents.workflow", projectId: projectId || null, input: { presetId, request: request.trim() || undefined, disabled, enabled, added } }, idempotent: true });
      router.push(`/app/runs/${r.runId}`);
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); setBusy(false); }
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        <section aria-label="Workflow presets" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {presets.map((p) => (
            <button key={p.id} type="button" onClick={() => choose(p.id)} aria-pressed={presetId === p.id} data-testid={`preset-${p.id}`}
              className={`card flex min-w-0 flex-col gap-1.5 p-4 text-left transition-colors ${presetId === p.id ? "border-spruce ring-1 ring-spruce" : "hover:border-line-strong"}`}>
              <span className="flex items-center justify-between gap-2"><span className="truncate text-[14.5px] font-semibold">{p.name}</span>{p.recommended && <span className="shrink-0 rounded-full bg-spruce/15 px-2 py-0.5 text-[11px] font-medium text-spruce">Recommended</span>}</span>
              <span className="line-clamp-2 text-[13px] text-ink-2">{p.summary}</span>
              <span className="caption mt-auto pt-1">{p.stages} stages · about {p.estimate} credits · {p.recommendedFor}</span>
            </button>
          ))}
        </section>

        <section aria-label="Execution plan" className="flex flex-col gap-4">
          {plan.stages.map((st, n) => (
            <div key={st.id} className="card flex min-w-0 flex-col" data-testid={`stage-${st.id}`}>
              <div className="flex flex-col gap-1 border-b border-line px-4 py-3">
                <div className="flex items-center gap-2"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-paper-2 text-[12px] font-semibold">{n + 1}</span><h3 className="text-[14.5px] font-semibold">{st.title}</h3>{st.gate && <span className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-muted"><ShieldCheck size={12} />Quality gate</span>}</div>
                <p className="text-[13px] text-ink-2">{st.goal}. Delivers: {st.deliverables.join(", ")}.</p>
              </div>
              <ul className="divide-y divide-line">
                {st.steps.map((x) => (
                  <li key={x.key} className={`flex items-start gap-3 px-4 py-3 ${x.active ? "" : "opacity-60"}`}>
                    <input type="checkbox" checked={x.active} disabled={!!x.reason} onChange={() => flip(x)} aria-label={`${x.active ? "Exclude" : "Include"} ${x.title}`} className="mt-1 size-4 shrink-0 accent-[var(--spruce)]" />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-2 text-[13.5px] font-medium">{x.title}{x.kind === "agent" && <span className="rounded-full bg-paper-2 px-2 py-0.5 text-[11px] font-normal text-muted">Saves into its module</span>}{x.optional && <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-normal text-muted">Optional</span>}</span>
                      <span className="text-[12.5px] text-ink-2">{x.task}</span>
                      {x.reason && <span className="caption">{x.reason}: choose a venture to include this step.</span>}
                    </div>
                    <span className="mono shrink-0 text-[12px] text-muted">{x.credits} cr</span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-line px-4 py-2.5">
                {adding === st.id ? (
                  <Select autoFocus defaultValue="" aria-label={`Add a specialist to ${st.title}`} onChange={(e) => { if (e.target.value) setAdded((a) => [...a, { stageId: st.id, id: e.target.value }]); setAdding(null); }} onBlur={() => setAdding(null)}>
                    <option value="">Choose a specialist…</option>
                    {addable.filter((s) => !st.steps.some((x) => x.key === `s:${s.id}`)).map((s) => <option key={s.id} value={s.id}>{s.name} · {s.category} · {s.credits} cr</option>)}
                  </Select>
                ) : (
                  <button type="button" onClick={() => setAdding(st.id)} className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink"><Plus size={13} />Add a specialist to this stage</button>
                )}
              </div>
            </div>
          ))}
        </section>
      </div>

      <aside className="flex flex-col gap-4 xl:sticky xl:top-6 xl:self-start" aria-label="Start">
        <div className="card flex flex-col gap-4 p-4">
          <div className="flex items-center gap-2"><Rocket size={18} className="text-spruce" /><h2 className="text-[15px] font-semibold">{plan.name}</h2></div>
          {projects.length > 0
            ? <Field label="Venture"><Select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">No venture</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            : <p className="caption">Create a venture first to include the steps that save into Founder Intelligence, Design Studio and Growth.</p>}
          <Field label="Goal (optional)" hint="One sentence; specialists also read your saved venture."><Textarea value={request} onChange={(e) => setRequest(e.target.value)} maxLength={2000} rows={3} placeholder="Get the first five customers to pay" /></Field>
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-[13px]" data-testid="workflow-estimate">
            <dt className="text-muted">Steps switched on</dt><dd className="mono text-right">{plan.activeSteps}</dd>
            <dt className="text-muted">Step budgets</dt><dd className="mono text-right">{plan.credits.steps}</dd>
            <dt className="text-muted">Report and one revision</dt><dd className="mono text-right">{plan.credits.overhead}</dd>
            <dt className="font-medium">Estimated credits</dt><dd className="mono text-right font-semibold">{plan.credits.total}</dd>
            <dt className="text-muted">Available</dt><dd className={`mono text-right ${short ? "text-danger" : ""}`}>{available}</dd>
          </dl>
          <p className="caption">Credits are held when it starts and you are charged only for the work completed; the rest is released. Steps run in parallel within a stage.</p>
          {canRun && <Button variant="primary" celebrate="Let's make it happen!" onClick={start} loading={busy} disabled={!plan.activeSteps || short} data-testid="start-workflow"><Sparkle size={15} />Start {plan.name}</Button>}
          {short && <p className="caption text-danger">Not enough credits: switch some steps off or top up in Billing.</p>}
        </div>
        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface p-3 text-[12.5px] text-ink-2"><Check size={14} className="mt-0.5 shrink-0 text-spruce" />Nothing is published, sent or paid for without your approval. Drafts and designs are saved for you to review.</div>
      </aside>
    </div>
  );
}
