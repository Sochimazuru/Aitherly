"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Copy, CheckCircle, Trash, PencilSimple, EnvelopeSimple, Info } from "@phosphor-icons/react";
import { Badge, Card, EmptyState, Section, timeAgo } from "@/components/ui";
import { Button, Dialog, Field, Input, Select, Textarea, useToast } from "@/components/ui/client";
import { RunLive } from "@/components/run-live";
import { api } from "@/lib/client/api";

export function NewPage({ ws, projects }: { ws: string; projects: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [title, setTitle] = useState("Founding members");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function create() {
    setBusy(true);
    try { const p = await api<{ id: string }>(`/api/v1/w/${ws}/growth/pages`, { body: { projectId, title } }); router.push(`/app/growth/pages/${p.id}`); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); setBusy(false); }
  }
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)} disabled={!projects.length} data-testid="new-page"><Plus size={16} />New landing page</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New landing page" description="Starts from your venture brief, with an opt-in waitlist form."
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" celebrate="Let's launch it" onClick={create} loading={busy} disabled={title.trim().length < 2}>Create page</Button></>}>
        <div className="flex flex-col gap-4">
          <Field label="Venture"><Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Page title"><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} /></Field>
        </div>
      </Dialog>
    </>
  );
}

interface Draft { id: string; project: string; audience: string; channel: string; subject: string; body: string; status: string; created_at: string; sent_at: string | null }

export function Drafts({ ws, drafts, projects, pages, canWrite, canRun }: { ws: string; drafts: Draft[]; projects: { id: string; name: string }[]; pages: { id: string; title: string; project_id: string }[]; canWrite: boolean; canRun: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [gen, setGen] = useState(false);
  const [f, setF] = useState({ projectId: projects[0]?.id ?? "", audience: "", channel: "email", count: "3", pageId: "" });
  const [runId, setRunId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  async function generate() {
    setBusy(true);
    try {
      const r = await api<{ runId: string }>(`/api/v1/w/${ws}/growth/drafts`, { body: { projectId: f.projectId, audience: f.audience, channel: f.channel, count: Number(f.count), pageId: f.pageId || undefined }, idempotent: true });
      setRunId(r.runId); setGen(false);
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  async function act(d: Draft, what: "copy" | "sent" | "delete") {
    try {
      if (what === "copy") { await navigator.clipboard.writeText(d.subject ? `Subject: ${d.subject}\n\n${d.body}` : d.body); toast({ tone: "success", text: "Copied. Paste it into your own email or message app." }); return; }
      if (what === "sent") { await api(`/api/v1/w/${ws}/growth/drafts/${d.id}/sent`, { method: "POST" }); toast({ tone: "success", text: "Marked as sent by you. Aitherly did not send anything." }); }
      if (what === "delete") { await api(`/api/v1/w/${ws}/growth/drafts/${d.id}`, { method: "DELETE" }); toast({ tone: "success", text: "Draft deleted" }); }
      router.refresh();
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  async function saveEdit() {
    if (!edit) return;
    setBusy(true);
    try { await api(`/api/v1/w/${ws}/growth/drafts/${edit.id}`, { method: "PATCH", body: { subject: edit.subject, body: edit.body, status: edit.status === "sent_manually" ? "ready" : edit.status } }); setEdit(null); router.refresh(); toast({ tone: "success", text: "Draft saved" }); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  return (
    <Section title="Outreach drafts" description="Short, honest messages for you to personalise and send from your own account. Placeholders like {{first name}} are for you to fill."
      actions={canRun && <Button variant="secondary" onClick={() => setGen(true)} data-testid="draft-outreach"><EnvelopeSimple size={15} />Draft messages</Button>}>
      {runId && <RunLive ws={ws} runId={runId} title="Outreach Writer" compact onDone={() => router.refresh()} />}
      {drafts.length ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {drafts.map((d) => (
            <Card key={d.id} className="flex flex-col gap-3 p-4" data-testid="draft-card">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col"><span className="title-card truncate">{d.subject || `${d.channel} message`}</span><span className="caption truncate">{d.project} · to {d.audience} · {timeAgo(d.created_at)}</span></div>
                <div className="flex shrink-0 items-center gap-1.5">{d.status === "sent_manually" ? <Badge tone="spruce">Sent by you</Badge> : d.status === "ready" ? <Badge tone="amber">Ready</Badge> : <Badge>Draft</Badge>}</div>
              </div>
              <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-[13px] leading-6 text-ink-2">{d.body}</p>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => act(d, "copy")}><Copy size={14} />Copy</Button>
                {canWrite && d.status !== "sent_manually" && <Button size="sm" variant="ghost" onClick={() => setEdit(d)}><PencilSimple size={14} />Edit</Button>}
                {canWrite && d.status !== "sent_manually" && <Button size="sm" variant="ghost" onClick={() => act(d, "sent")} data-testid="mark-sent"><CheckCircle size={14} />I sent this myself</Button>}
                {canWrite && <Button size="sm" variant="ghost" onClick={() => act(d, "delete")} aria-label="Delete draft"><Trash size={14} /></Button>}
              </div>
              {d.sent_at && <p className="caption">You marked this sent {timeAgo(d.sent_at)}. Aitherly has no sending capability.</p>}
            </Card>
          ))}
        </div>
      ) : <EmptyState compact title="No drafts yet" description="Describe who you want to reach. You get a few drafts to edit, never automatic sends." />}
      <Dialog open={gen} onClose={() => setGen(false)} title="Draft outreach messages" description="Drafts only. Nothing is sent and no contact data is collected."
        footer={<><Button variant="ghost" onClick={() => setGen(false)}>Cancel</Button><Button variant="accent" celebrate="Let's reach them" onClick={generate} loading={busy} disabled={f.audience.trim().length < 3}>Draft · 2 credits</Button></>}>
        <div className="flex flex-col gap-4">
          <Field label="Venture"><Select value={f.projectId} onChange={(e) => setF({ ...f, projectId: e.target.value })}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Who are you writing to?" hint="A group, not a list of people"><Input value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} maxLength={200} placeholder="Owners of independent coffee shops" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Channel"><Select value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })}><option value="email">Email</option><option value="linkedin">LinkedIn</option><option value="community">Community post</option><option value="other">Other</option></Select></Field>
            <Field label="Drafts"><Select value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</Select></Field>
          </div>
          {pages.length > 0 && <Field label="Link a published page (optional)"><Select value={f.pageId} onChange={(e) => setF({ ...f, pageId: e.target.value })}><option value="">No link</option>{pages.filter((p) => p.project_id === f.projectId).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select></Field>}
          <p className="flex items-start gap-2 text-[12.5px] text-muted"><Info size={14} className="mt-0.5 shrink-0" />Send each message yourself, to people who would expect to hear from you, and honour any request to stop.</p>
        </div>
      </Dialog>
      <Dialog open={!!edit} onClose={() => setEdit(null)} title="Edit draft" wide footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" onClick={saveEdit} loading={busy}>Save draft</Button></>}>
        {edit && (
          <div className="flex flex-col gap-4">
            {edit.channel === "email" && <Field label="Subject"><Input value={edit.subject} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} maxLength={200} /></Field>}
            <Field label="Message"><Textarea value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} rows={10} maxLength={5000} /></Field>
            <Field label="Status"><Select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option value="draft">Draft</option><option value="ready">Ready to send</option></Select></Field>
          </div>
        )}
      </Dialog>
    </Section>
  );
}
