"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Globe, MagicWand, Plus, X, ArrowSquareOut, DownloadSimple, UserMinus, Trash } from "@phosphor-icons/react";
import { Badge, Card, CardHeader, EmptyState, Section, timeAgo } from "@/components/ui";
import { Button, Field, Input, Textarea, useToast } from "@/components/ui/client";
import { RunAction } from "@/components/run-action";
import { api } from "@/lib/client/api";

interface Content {
  headline: string; subheadline: string; cta: string; proof: string; benefits: { title: string; body: string }[];
  steps: string[]; faq: { q: string; a: string }[]; consentText: string; accent: string;
}

export function PageEditor({ ws, page, url, entries, liveRunId, canWrite, canRun }: {
  ws: string; page: { id: string; title: string; slug: string; status: string; content: Content }; url: string;
  entries: { id: string; email: string; name: string | null; status: string; consented_at: string }[]; liveRunId: string | null; canWrite: boolean; canRun: boolean;
}) {
  const [title, setTitle] = useState(page.title);
  const [c, setC] = useState<Content>(page.content);
  const [saved, setSaved] = useState(JSON.stringify({ title: page.title, c: page.content }));
  const [busy, setBusy] = useState(false);
  const [stamp, setStamp] = useState(0);
  const router = useRouter();
  const toast = useToast();
  const dirty = JSON.stringify({ title, c }) !== saved;
  async function save() {
    setBusy(true);
    try { await api(`/api/v1/w/${ws}/growth/pages/${page.id}`, { method: "PUT", body: { title, content: c } }); setSaved(JSON.stringify({ title, c })); setStamp(Date.now()); toast({ tone: "success", text: page.status === "published" ? "Saved. Publish again to update the live page." : "Saved" }); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  async function entry(id: string, what: "unsubscribe" | "erase") {
    try { await api(`/api/v1/w/${ws}/growth/entries/${id}`, { method: what === "erase" ? "DELETE" : "POST" }); toast({ tone: "success", text: what === "erase" ? "Erased" : "Unsubscribed and added to the suppression list" }); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  const up = (patch: Partial<Content>) => setC({ ...c, ...patch });
  return (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[440px_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Content" meta={dirty ? "Unsaved changes" : "Saved"} actions={canWrite && <Button size="sm" variant="primary" onClick={save} loading={busy} disabled={!dirty} data-testid="save-page">Save</Button>} />
          <div className="flex max-h-[78vh] flex-col gap-4 overflow-y-auto p-4">
            {canRun && <RunAction ws={ws} endpoint={`/api/v1/w/${ws}/growth/pages/${page.id}/copy`} label="Draft hero copy" icon={<MagicWand size={15} />} variant="secondary" estimate="2 credits · review before publishing" title="Landing Page Copywriter" />}
            <Field label="Page title"><Input value={title} disabled={!canWrite} onChange={(e) => setTitle(e.target.value)} maxLength={80} /></Field>
            <Field label="Headline" hint="Outcome plus audience"><Input value={c.headline} disabled={!canWrite} onChange={(e) => up({ headline: e.target.value })} maxLength={120} data-testid="page-headline" /></Field>
            <Field label="Subheadline"><Textarea value={c.subheadline} disabled={!canWrite} onChange={(e) => up({ subheadline: e.target.value })} maxLength={300} rows={2} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Button"><Input value={c.cta} disabled={!canWrite} onChange={(e) => up({ cta: e.target.value })} maxLength={40} /></Field>
              <Field label="Accent colour"><Input type="color" value={c.accent} disabled={!canWrite} onChange={(e) => up({ accent: e.target.value })} className="h-9 p-1" /></Field>
            </div>
            <Field label="Proof line" hint="Only facts you can stand behind"><Input value={c.proof} disabled={!canWrite} onChange={(e) => up({ proof: e.target.value })} maxLength={160} /></Field>
            <div className="flex flex-col gap-2"><span className="text-[13px] font-medium">Benefits</span>
              {c.benefits.map((b, i) => (
                <div key={i} className="flex flex-col gap-1.5 rounded-lg border border-line p-2.5">
                  <div className="flex gap-2"><Input value={b.title} disabled={!canWrite} onChange={(e) => up({ benefits: c.benefits.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} aria-label="Benefit title" maxLength={80} />
                    {canWrite && c.benefits.length > 1 && <button type="button" aria-label="Remove benefit" onClick={() => up({ benefits: c.benefits.filter((_, j) => j !== i) })} className="px-1 text-faint hover:text-ink"><X size={14} /></button>}</div>
                  <Textarea value={b.body} disabled={!canWrite} onChange={(e) => up({ benefits: c.benefits.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)) })} aria-label="Benefit text" rows={2} maxLength={240} />
                </div>
              ))}
              {canWrite && c.benefits.length < 5 && <Button size="sm" variant="ghost" className="self-start" onClick={() => up({ benefits: [...c.benefits, { title: "Another benefit", body: "" }] })}><Plus size={13} />Add benefit</Button>}
            </div>
            <Field label="How it works (one step per line)"><Textarea value={c.steps.join("\n")} disabled={!canWrite} onChange={(e) => up({ steps: e.target.value.split("\n").filter((s) => s.trim()).slice(0, 4) })} rows={3} /></Field>
            <Field label="Consent statement" hint="Shown next to a required checkbox. Stored with each sign up."><Textarea value={c.consentText} disabled={!canWrite} onChange={(e) => up({ consentText: e.target.value })} rows={3} maxLength={400} /></Field>
          </div>
        </Card>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Preview" meta={dirty ? "Save to refresh the preview" : "Exactly what the site host serves: no scripts, no cookies"} actions={page.status === "published" && <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] text-spruce hover:underline">Open live page<ArrowSquareOut size={12} /></a>} />
            <iframe key={stamp} title="Landing page preview" src={`/api/v1/w/${ws}/growth/pages/${page.id}/preview`} sandbox="" className="h-[560px] w-full rounded-b-xl border-0 bg-surface" />
          </Card>
          <Card className="flex flex-col gap-3 p-4">
            <div className="flex flex-col gap-1"><span className="title-card">Publish</span><p className="text-[13px] text-muted">{page.status === "published" ? `Live on the local site host at ${url}. Publishing again replaces it with a new immutable version.` : "The first publish waits for an owner or admin to approve it. The page will be served on the local site host only."}</p></div>
            {canRun && <RunAction ws={ws} endpoint={`/api/v1/w/${ws}/growth/pages/${page.id}/publish`} label={page.status === "published" ? "Publish update" : "Publish page"} icon={<Globe size={15} />} estimate={page.status === "published" ? "No approval needed for updates" : "Needs approval · uses 1 published page"} title="Landing Page Publisher" disabled={dirty} disabledReason={dirty ? "Save first" : undefined} initialRunId={liveRunId} />}
          </Card>
        </div>
      </div>
      <Section title={`Waitlist (${entries.filter((e) => e.status === "subscribed").length} opted in)`} description="Only people who ticked the consent box on your page. Each entry keeps the consent they gave."
        actions={entries.length > 0 && <a href={`/api/v1/w/${ws}/growth/pages/${page.id}/entries?format=csv`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-[13px] hover:bg-surface-2"><DownloadSimple size={14} />CSV</a>}>
        {entries.length ? (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">Email</th><th className="px-2 font-medium">Name</th><th className="px-2 font-medium">Status</th><th className="px-2 font-medium">Opted in</th><th className="px-4" /></tr></thead>
              <tbody className="divide-y divide-line">{entries.map((e) => (
                <tr key={e.id}><td className="mono px-4 py-2 text-[12.5px]">{e.email}</td><td className="px-2 text-ink-2">{e.name ?? "–"}</td><td className="px-2"><Badge tone={e.status === "subscribed" ? "spruce" : "neutral"}>{e.status}</Badge></td><td className="px-2 text-muted">{timeAgo(e.consented_at)}</td>
                  <td className="px-4 text-right">{canWrite && <span className="inline-flex gap-1">{e.status === "subscribed" && <Button size="sm" variant="ghost" onClick={() => entry(e.id, "unsubscribe")}><UserMinus size={14} />Unsubscribe</Button>}<Button size="sm" variant="ghost" onClick={() => entry(e.id, "erase")} aria-label="Erase"><Trash size={14} /></Button></span>}</td></tr>))}</tbody>
            </table>
          </div>
        ) : <EmptyState compact title="No sign ups yet" description={page.status === "published" ? `Share ${url}. Sign ups appear here within a few seconds.` : "Publish the page to start collecting opt-ins."} />}
      </Section>
    </div>
  );
}
