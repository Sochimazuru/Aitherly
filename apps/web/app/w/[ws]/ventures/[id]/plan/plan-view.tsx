"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, PencilSimple, ArrowCounterClockwise, CheckCircle, XCircle, DownloadSimple } from "@phosphor-icons/react";
import { Badge, Card, CardHeader, EmptyState, Provenance, cx, timeAgo, type ProvenanceKind } from "@/components/ui";
import { Button, Textarea, useToast } from "@/components/ui/client";
import { RunAction } from "@/components/run-action";
import { api } from "@/lib/client/api";

function Body({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/);
  return (
    <div className="prose-plan flex flex-col gap-3">
      {blocks.map((b, i) => b.split("\n").every((l) => l.startsWith("- ")) ? <ul key={i}>{b.split("\n").map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul> : <p key={i} className="whitespace-pre-wrap">{b}</p>)}
    </div>
  );
}

export function PlanView({ ws, projectId, plan, versions, latest, canWrite, canRun, liveRunId }: { ws: string; projectId: string; plan: any; versions: any[]; latest: number; canWrite: boolean; canRun: boolean; liveRunId: string | null }) {
  const [editing, setEditing] = useState(false);
  const [sections, setSections] = useState<any[]>(plan?.sections ?? []);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const isLatest = plan?.version === latest;
  const base = `/app/projects/${projectId}/plan`;

  async function save() {
    setBusy(true);
    try { const r = await api<{ version: number }>(`/api/v1/w/${ws}/founder/${projectId}/plan/edit`, { body: { baseVersion: plan.version, sections, note: "Edited sections" } }); toast({ tone: "success", text: `Saved as version ${r.version}` }); setEditing(false); router.push(base); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  async function restore() {
    setBusy(true);
    try { const r = await api<{ version: number }>(`/api/v1/w/${ws}/founder/${projectId}/plan/restore`, { body: { version: plan.version } }); toast({ tone: "success", text: `Version ${plan.version} restored as version ${r.version}` }); router.push(base); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  function download() {
    const md = [`# Business plan (version ${plan.version})`, "", ...plan.sections.flatMap((s: any) => [`## ${s.heading}`, `_${s.provenance.replace("_", " ")}_`, "", s.body, ""])].join("\n");
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    const a = document.createElement("a"); a.href = url; a.download = `business-plan-v${plan.version}.md`; a.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
      <div className="flex flex-col gap-4">
        {canRun && <RunAction ws={ws} endpoint={`/api/v1/w/${ws}/founder/${projectId}/plan`} label={plan ? "Compile a new version" : "Compile business plan"} icon={<FileText size={16} />} estimate="Up to 4 credits · verdict is computed, not written" title="Business Plan Advisor" variant={plan ? "secondary" : "accent"} initialRunId={liveRunId} />}
        {!plan ? <EmptyState icon={<FileText size={18} />} title="No business plan yet" description="The compiler assembles saved work into an editable plan with a verdict computed from your numbers and panel." /> : (
          <>
            {!isLatest && <div className="flex items-center justify-between gap-3 rounded-xl border border-amber/30 bg-amber-soft px-4 py-2.5 text-[13px] text-amber"><span>You are viewing version {plan.version}. The latest is version {latest}.</span>{canWrite && <Button size="sm" variant="secondary" onClick={restore} loading={busy}><ArrowCounterClockwise size={14} />Restore this version</Button>}</div>}
            <Card>
              <CardHeader title={`Business plan · version ${plan.version}`} meta={`${plan.source === "agent" ? "Compiled" : plan.source === "edit" ? "Edited" : "Restored"} ${timeAgo(plan.created_at)}${plan.note ? ` · ${plan.note}` : ""}`}
                actions={<>
                  <Button size="sm" variant="ghost" onClick={download}><DownloadSimple size={14} />Markdown</Button>
                  {canWrite && isLatest && !editing && <Button size="sm" variant="secondary" onClick={() => { setSections(plan.sections); setEditing(true); }} data-testid="edit-plan"><PencilSimple size={14} />Edit</Button>}
                  {editing && <><Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button><Button size="sm" variant="primary" onClick={save} loading={busy} data-testid="save-plan">Save version</Button></>}
                </>} />
              <div className={cx("flex flex-col gap-1 border-b border-line p-4", plan.verdict === "Profitable" ? "bg-spruce-soft/40" : plan.verdict === "Not yet" ? "bg-amber-soft/50" : "")}>
                <div className="flex items-center gap-2"><span className="eyebrow">Computed verdict</span><Provenance kind="calculated" /></div>
                <div className="text-2xl font-semibold tracking-tight">{plan.verdict}</div>
                <ul className="mt-1 flex flex-col gap-1">{plan.checks.map((c: any, i: number) => <li key={i} className="flex items-start gap-2 text-[13px] text-ink-2">{c.ok ? <CheckCircle size={16} weight="fill" className="mt-0.5 shrink-0 text-spruce" /> : <XCircle size={16} weight="fill" className="mt-0.5 shrink-0 text-danger" />}{c.text}</li>)}</ul>
              </div>
              <div className="divide-y divide-line">
                {(editing ? sections : plan.sections).filter((s: any) => s.key !== "verdict").map((s: any) => (
                  <section key={s.key} className="flex flex-col gap-2 px-4 py-4" id={s.key}>
                    <div className="flex items-center justify-between gap-2"><h3 className="text-[15px] font-semibold">{s.heading}</h3><Provenance kind={s.provenance as ProvenanceKind} /></div>
                    {editing && s.provenance !== "calculated" ? (
                      <Textarea aria-label={s.heading} value={s.body} rows={Math.min(14, Math.max(3, s.body.split("\n").length + 1))} onChange={(e) => setSections(sections.map((x) => (x.key === s.key ? { ...x, body: e.target.value } : x)))} />
                    ) : <Body text={s.body} />}
                  </section>
                ))}
              </div>
            </Card>
            {editing && <p className="caption">Edited sections are marked as your assumption. Calculated sections stay locked so the verdict always matches the numbers.</p>}
          </>
        )}
      </div>
      <aside className="flex flex-col gap-3">
        <div className="eyebrow">Version history</div>
        {versions.length ? (
          <ol className="flex flex-col gap-1">
            {versions.map((v) => (
              <li key={v.version}>
                <Link href={v.version === latest ? base : `${base}?v=${v.version}`} className={cx("flex flex-col rounded-lg border px-3 py-2 transition-colors", v.version === plan?.version ? "border-line-strong bg-surface" : "border-transparent hover:bg-paper-2")}>
                  <span className="flex items-center justify-between text-[13px] font-medium">Version {v.version}<Badge tone={v.verdict === "Profitable" ? "spruce" : v.verdict === "Not yet" ? "amber" : "neutral"}>{v.verdict}</Badge></span>
                  <span className="caption">{v.source === "agent" ? "Compiled" : v.source === "edit" ? "Edited" : "Restored"} {timeAgo(v.created_at)}{v.author ? ` by ${v.author.split(" ")[0]}` : ""}</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : <p className="caption">Versions appear here.</p>}
      </aside>
    </div>
  );
}
