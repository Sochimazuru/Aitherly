"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkle, Plus, PencilSimple, Check } from "@phosphor-icons/react";
import { Badge, Card, CardHeader, Section, cx, timeAgo } from "@/components/ui";
import { Button, Field, Input, Select, Textarea, Toggle, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

interface AgentOpt { key: string; name: string; description: string; strategy: string; maxCredits: number }

const EXAMPLES: Record<string, string> = {
  "agents.team_router": "Plan the launch week for the first 40 members",
  "agents.analyst": "Which number should I improve first, price or volume?",
  "agents.copywriter": "Write three headline options for the waitlist page",
  "agents.planner": "Turn the next two weeks into a task list",
  "agents.idea_sprint": "How do we get the first 20 paying customers?",
  "agents.launch_pipeline": "Prepare the soft launch for next month",
  "agents.assistant": "Help with pricing",
};

export function StartTask({ ws, agents, projects, team }: { ws: string; agents: AgentOpt[]; projects: { id: string; name: string }[]; team: { key: string; name: string }[] }) {
  const [agent, setAgent] = useState(agents.find((a) => a.key === "agents.team_router")?.key ?? agents[0]?.key);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [text, setText] = useState(EXAMPLES["agents.team_router"]);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const a = agents.find((x) => x.key === agent);
  async function start() {
    setBusy(true);
    try {
      const r = await api<{ threadId: string }>(`/api/v1/w/${ws}/threads`, { body: { title: text.slice(0, 80), projectId: projectId || null, agent, text }, idempotent: true });
      router.push(`/app/agents/${r.threadId}`);
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); setBusy(false); }
  }
  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-1"><h2 className="heading-section">Start a task</h2><p className="text-[13px] text-muted">Pick who should work on it. The team channel routes your message to the right member{team.length ? `: ${team.map((t) => t.name).join(", ")}` : ""}.</p></div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Agent">
        {agents.map((x) => (
          <button key={x.key} type="button" role="radio" aria-checked={agent === x.key} onClick={() => { setAgent(x.key); if (!text || Object.values(EXAMPLES).includes(text)) setText(EXAMPLES[x.key] ?? ""); }}
            className={cx("flex flex-col gap-0.5 rounded-lg border p-2.5 text-left transition-colors duration-200", agent === x.key ? "border-spruce bg-spruce-soft/50" : "border-line hover:border-line-strong")}>
            <span className="text-[13px] font-medium">{x.name}</span><span className="caption">{x.strategy === "fanout" ? "Fan-out" : x.strategy === "router" ? "Router" : x.strategy === "pipeline" ? "Pipeline" : "Single"} · up to {x.maxCredits} cr</span>
          </button>
        ))}
      </div>
      {a && <p className="text-[13px] text-ink-2">{a.description}</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
        <Field label="Task"><Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={4000} data-testid="task-text" /></Field>
        <Field label="Venture"><Select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">Workspace (no venture)</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
      </div>
      <div className="flex items-center gap-3"><Button variant="accent" onClick={start} loading={busy} disabled={!text.trim()} data-testid="start-task"><Sparkle size={16} />Start task</Button><span className="caption">Credits are held at start and only used work is charged.</span></div>
    </Card>
  );
}

export function TeamEditor({ ws, members, canEdit }: { ws: string; members: { id: string; key: string; name: string; focus: string; enabled: boolean }[]; canEdit: boolean }) {
  const [list, setList] = useState(members);
  const [editing, setEditing] = useState<string | null>(null);
  const toast = useToast();
  async function patch(id: string, body: Record<string, unknown>) {
    try { const r = await api<any>(`/api/v1/w/${ws}/agents/team/${id}`, { method: "PATCH", body }); setList((l) => l.map((m) => (m.id === id ? { ...m, name: r.display_name, focus: r.focus_note, enabled: r.enabled } : m))); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  return (
    <Card>
      <CardHeader title="Your team" meta="Rename members or switch them off. The router only uses enabled members." />
      <ul className="divide-y divide-line">
        {list.map((m) => (
          <li key={m.id} className="flex items-start gap-3 px-4 py-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {editing === m.id ? (
                <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); patch(m.id, { displayName: String(f.get("name")), focusNote: String(f.get("focus")) }); setEditing(null); }}>
                  <Input name="name" defaultValue={m.name} maxLength={40} aria-label="Display name" />
                  <Input name="focus" defaultValue={m.focus} maxLength={160} aria-label="Focus" />
                  <div className="flex gap-2"><Button size="sm" type="submit" variant="primary"><Check size={14} />Save</Button><Button size="sm" type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div>
                </form>
              ) : (
                <>
                  <span className="flex items-center gap-2 text-[13.5px] font-medium">{m.name}{canEdit && <button type="button" aria-label={`Rename ${m.name}`} onClick={() => setEditing(m.id)} className="text-faint hover:text-ink"><PencilSimple size={13} /></button>}</span>
                  <span className="caption">{m.focus}</span>
                  <span className="mono text-[10.5px] text-faint">{m.key}</span>
                </>
              )}
            </div>
            <Toggle checked={m.enabled} disabled={!canEdit} onChange={(v) => patch(m.id, { enabled: v })} label={`${m.name} enabled`} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function TaskBoard({ ws, tasks, canWrite }: { ws: string; tasks: { id: string; title: string; status: string; assignee: string | null; fromRun: string | null; created_at: string }[]; canWrite: boolean }) {
  const [list, setList] = useState(tasks);
  const [title, setTitle] = useState("");
  const toast = useToast();
  async function move(id: string, status: string) {
    setList((l) => l.map((t) => (t.id === id ? { ...t, status } : t)));
    try { await api(`/api/v1/w/${ws}/agents/tasks/${id}`, { method: "PATCH", body: { status } }); } catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  async function add() {
    try { const t = await api<any>(`/api/v1/w/${ws}/agents/tasks`, { body: { title } }); setList((l) => [{ id: t.id, title: t.title, status: t.status, assignee: t.assignee_agent, fromRun: null, created_at: t.created_at }, ...l]); setTitle(""); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  const cols = [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]] as const;
  return (
    <Section title="Team board" description="Tasks created by agents (the planner adds them) and by you.">
      {canWrite && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (title.trim().length > 1) add(); }}><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task" maxLength={200} /><Button type="submit" variant="secondary" disabled={title.trim().length < 2}><Plus size={14} />Add</Button></form>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {cols.map(([k, label]) => {
          const items = list.filter((t) => t.status === k);
          return (
            <div key={k} className="flex flex-col gap-2 rounded-xl bg-paper-2 p-2">
              <div className="flex items-center justify-between px-1.5 pt-1"><span className="text-[12.5px] font-medium text-ink-2">{label}</span><span className="mono text-[11px] text-muted">{items.length}</span></div>
              {items.map((t) => (
                <div key={t.id} className="card flex flex-col gap-2 p-2.5 animate-fade">
                  <span className={cx("text-[13px]", k === "done" && "text-muted line-through")}>{t.title}</span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="caption">{t.assignee ? <Badge>{t.assignee}</Badge> : null} {timeAgo(t.created_at)}</span>
                    {canWrite && <select aria-label="Move task" value={t.status} onChange={(e) => move(t.id, e.target.value)} className="rounded border border-line bg-surface px-1 text-[11.5px] text-ink-2">{cols.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
                  </div>
                </div>
              ))}
              {!items.length && <p className="caption px-1.5 pb-2">Nothing here</p>}
            </div>
          );
        })}
      </div>
    </Section>
  );
}
