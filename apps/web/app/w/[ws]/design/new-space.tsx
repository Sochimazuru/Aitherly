"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "@phosphor-icons/react";
import { Button, Dialog, Field, Input, Segmented, Select, Textarea, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function NewSpace({ ws, projects, disabledReason }: { ws: string; projects: { id: string; name: string }[]; disabledReason: string | null }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ projectId: projects[0]?.id ?? "", name: "", platform: "web" as "web" | "mobile", brief: "" });
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function create() {
    setBusy(true);
    try { const s = await api<{ id: string }>(`/api/v1/w/${ws}/design/spaces`, { body: f }); router.push(`/app/design/${s.id}`); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); setBusy(false); }
  }
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)} disabled={!projects.length || !!disabledReason} title={disabledReason ?? undefined} data-testid="new-space"><Plus size={16} />New design space</Button>
      {disabledReason && <span className="caption">{disabledReason}</span>}
      <Dialog open={open} onClose={() => setOpen(false)} title="New design space" description="Screens for one product surface share a set of design tokens."
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" celebrate="Let's design it" onClick={create} loading={busy} disabled={!f.name.trim() || !f.projectId}>Create space</Button></>}>
        <div className="flex flex-col gap-4">
          <Field label="Venture"><Select value={f.projectId} onChange={(e) => setF({ ...f, projectId: e.target.value })}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} placeholder="Marketing site" /></Field>
          <div className="flex flex-col gap-1.5"><span className="text-[13px] font-medium">Platform</span><Segmented label="Platform" value={f.platform} onChange={(platform) => setF({ ...f, platform })} options={[{ value: "web", label: "Web" }, { value: "mobile", label: "Mobile" }]} /></div>
          <Field label="What is it for?" hint="Optional. The Product Designer reads this with your venture brief."><Textarea value={f.brief} onChange={(e) => setF({ ...f, brief: e.target.value })} maxLength={2000} /></Field>
        </div>
      </Dialog>
    </>
  );
}
