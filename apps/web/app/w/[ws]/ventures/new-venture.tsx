"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "@phosphor-icons/react";
import { Button, Dialog, Field, Input, Textarea, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function NewVenture({ ws, openInitially }: { ws: string; openInitially: boolean }) {
  const [open, setOpen] = useState(openInitially);
  const [f, setF] = useState({ name: "", tagline: "", problem: "", customer: "" });
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function create() {
    setBusy(true);
    try {
      const p = await api<{ id: string }>(`/api/v1/w/${ws}/projects`, { body: { name: f.name, tagline: f.tagline } });
      if (f.problem || f.customer) await api(`/api/v1/w/${ws}/projects/${p.id}/brief`, { method: "PUT", body: { problem: f.problem, customer: f.customer, solution: f.tagline } });
      toast({ tone: "success", text: `${f.name} created` });
      router.push(`/app/projects/${p.id}`);
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); setBusy(false); }
  }
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)} data-testid="new-venture"><Plus size={16} />New venture</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New venture" description="You can refine everything later. Start with the problem and who has it."
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" celebrate="Your venture starts here" onClick={create} loading={busy} disabled={!f.name.trim()}>Create venture</Button></>}>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) create(); }}>
          <Field label="Name"><Input name="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} placeholder="Harbour Street Bakery" required /></Field>
          <Field label="One line description" hint="What it is, for whom"><Input name="tagline" value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} maxLength={160} placeholder="Sourdough subscriptions delivered before 8am" /></Field>
          <Field label="Problem"><Textarea name="problem" value={f.problem} onChange={(e) => setF({ ...f, problem: e.target.value })} maxLength={2000} placeholder="What goes wrong today, and how often?" /></Field>
          <Field label="Customer"><Input name="customer" value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} maxLength={2000} placeholder="Who has this problem most?" /></Field>
        </form>
      </Dialog>
    </>
  );
}
