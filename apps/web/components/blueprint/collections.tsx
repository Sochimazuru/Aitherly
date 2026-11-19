"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Dialog, Field, Input } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function NewCollection({ ws }: { ws: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false); const [name, setName] = useState(""); const [desc, setDesc] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  return (<>
    <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>New collection</Button>
    <Dialog open={open} onClose={() => setOpen(false)} title="New collection" description="A lesson or module for your cohort."
      footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!name.trim()} onClick={async () => {
        setBusy(true); setErr(null);
        try { await api(`/api/v1/w/${ws}/blueprint/collections`, { body: { name: name.trim(), description: desc } }); setOpen(false); setName(""); setDesc(""); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
      }}>Create</Button></>}>
      <div className="flex flex-col gap-3"><Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
        <Field label="Description"><Input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={1000} /></Field>
        {err && <p className="text-[13px] text-danger" role="alert">{err}</p>}</div>
    </Dialog>
  </>);
}
