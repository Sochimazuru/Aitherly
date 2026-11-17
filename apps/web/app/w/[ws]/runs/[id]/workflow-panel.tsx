import Link from "next/link";
import { CheckCircle, Circle, CircleNotch, WarningCircle, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { Card, CardHeader } from "@/components/ui";
import { AutoRefresh } from "./auto-refresh";

type Ev = { type: string; data: any };
/** Workflow progress for people: stages, who did what, outcomes and credits. Technical traces stay on each step's run. */
export function WorkflowPanel({ events, children, live, held, consumed }: { events: Ev[]; children: { id: string; credits_consumed: number; status: string }[]; live: boolean; held: number; consumed: number }) {
  const items = events.filter((e) => e.type === "item").map((e) => e.data);
  const plan = items.find((x) => x.kind === "workflow_plan")?.item;
  if (!plan) return null;
  const stageState = (id: string) => [...items].reverse().find((x) => x.kind === "workflow_stage" && x.item.stage === id)?.item ?? null;
  const steps = items.filter((x) => x.kind === "workflow_step").map((x) => x.item);
  const childCredits = new Map(children.map((c) => [c.id, c.credits_consumed]));
  const current = plan.stages.find((s: any) => stageState(s.id)?.status === "running" || stageState(s.id)?.status === "revising");
  return (
    <Card>
      <CardHeader title={`${plan.name}: progress`} meta={`${current ? `Now: ${current.title}` : live ? "Starting" : "Finished"} · estimate ${plan.credits.total} credits · held ${held} · charged ${consumed}`} />
      {live && <AutoRefresh seconds={4} />}
      <ol className="divide-y divide-line">
        {plan.stages.filter((s: any) => s.steps.length).map((s: any, n: number) => {
          const st = stageState(s.id);
          const state = st?.status === "done" ? "done" : st ? "running" : "pending";
          return (
            <li key={s.id} className="flex flex-col gap-2 px-4 py-3" data-testid={`wf-stage-${s.id}`} data-state={state}>
              <div className="flex items-center gap-2 text-[13.5px] font-medium">
                {state === "done" ? <CheckCircle size={16} weight="fill" className="text-spruce" /> : state === "running" ? <CircleNotch size={16} className="animate-spin text-ink-2" /> : <Circle size={16} className="text-line-strong" />}
                <span>{n + 1}. {s.title}</span>{s.gate && <ShieldCheck size={14} className="text-muted" aria-label="Quality gate" />}
                {st?.verdict && <span className={`rounded-full px-2 py-0.5 text-[11px] ${st.verdict === "pass" ? "bg-spruce/15 text-spruce" : "bg-amber-soft text-amber"}`}>{st.verdict === "pass" ? "Passed" : "Needs work"}</span>}
              </div>
              <ul className="flex flex-col gap-1.5 pl-6">
                {s.steps.map((p: any) => {
                  const done = steps.filter((x: any) => x.key === p.key || x.key === `revise:${p.key.slice(2)}`);
                  const last = done[done.length - 1];
                  return (
                    <li key={p.key} className="flex flex-col gap-0.5 text-[13px]">
                      <span className="flex items-center gap-2">
                        {last ? (last.status === "succeeded" ? <CheckCircle size={13} className="text-spruce" /> : <WarningCircle size={13} className="text-danger" />) : state === "running" ? <CircleNotch size={13} className="animate-spin text-muted" /> : <Circle size={13} className="text-line-strong" />}
                        {last?.runId ? <Link href={`/app/runs/${last.runId}`} className="hover:underline">{p.title}</Link> : <span>{p.title}</span>}
                        <span className="mono text-[11.5px] text-muted">{last?.runId && childCredits.has(last.runId) ? `${childCredits.get(last.runId)} of ${p.credits} cr` : `${p.credits} cr est.`}</span>
                        {done.length > 1 && <span className="caption">revised</span>}
                      </span>
                      {last?.summary && <span className="line-clamp-2 pl-5 text-[12.5px] text-ink-2">{last.summary}</span>}
                      {last?.error && <span className="pl-5 text-[12.5px] text-danger">{last.error}</span>}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
