"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, PencilSimple, Trash } from "@phosphor-icons/react";
import { Badge, EmptyState, Section } from "@/components/ui";
import { Button, Dialog, Field, Input, Select, Textarea, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

const CATS = ["customer", "problem", "demand", "pricing", "channel", "cost", "competition"] as const;
type A = { id: string; category: string; statement: string; provenance: "verified" | "assumption"; evidence: string; confidence: number };

export function AssumptionList({ ws, projectId, initial, canWrite }: { ws: string; projectId: string; initial: A[]; canWrite: boolean }) {
  const [items, setItems] = useState<A[]>(initial);
  const [edit, setEdit] = useState<Partial<A> | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  async function save() {
    if (!edit) return;
    setBusy(true);
    try {
      const body = { category: edit.category ?? "demand", statement: edit.statement ?? "", provenance: edit.provenance ?? "assumption", evidence: edit.evidence ?? "", confidence: Number(edit.confidence ?? 50) };
      const row = edit.id ? await api<A>(`/api/v1/w/${ws}/founder/assumptions/${edit.id}`, { method: "PATCH", body }) : await api<A>(`/api/v1/w/${ws}/founder/${projectId}/assumptions`, { body });
      setItems((xs) => (edit.id ? xs.map((x) => (x.id === row.id ? row : x)) : [...xs, row]));
      setEdit(null);
      toast({ tone: "success", text: edit.id ? "Assumption updated" : "Assumption added" });
      router.refresh();
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    try { await api(`/api/v1/w/${ws}/founder/assumptions/${id}`, { method: "DELETE" }); setItems((xs) => xs.filter((x) => x.id !== id)); toast({ tone: "success", text: "Assumption removed" }); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  const verified = items.filter((i) => i.provenance === "verified").length;
  return (
    <Section title="Assumptions" description={`${verified} of ${items.length} verified. Mark one verified only when you have evidence.`}
      actions={canWrite && <Button size="sm" variant="secondary" onClick={() => setEdit({ category: "demand", provenance: "assumption", confidence: 50 })}><Plus size={14} />Add</Button>}>
      {items.length ? (
        <ul className="card divide-y divide-line">
          {items.map((a) => (
            <li key={a.id} className="group flex items-start gap-3 px-4 py-3">
              <span className={a.provenance === "verified" ? "mt-0.5 shrink-0 text-[12px] font-medium text-spruce" : "mt-0.5 shrink-0 text-[12px] text-muted"}>{a.provenance === "verified" ? "Verified" : "To test"}</span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-sm text-ink">{a.statement}</p>
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                  <Badge>{a.category}</Badge>
                  <span>Confidence <span className="mono text-ink-2">{a.confidence}%</span></span>
                  {a.evidence && <span className="truncate">Evidence: {a.evidence}</span>}
                </div>
              </div>
              {canWrite && (
                <div className="flex shrink-0 gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <button type="button" aria-label="Edit assumption" onClick={() => setEdit(a)} className="rounded-md p-1.5 text-muted hover:bg-paper-2 hover:text-ink"><PencilSimple size={15} /></button>
                  <button type="button" aria-label="Delete assumption" onClick={() => remove(a.id)} className="rounded-md p-1.5 text-muted hover:bg-danger-soft hover:text-danger"><Trash size={15} /></button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : <EmptyState compact title="No assumptions yet" description="List what must be true for this venture to work. Test the riskiest one first." />}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit assumption" : "New assumption"}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" onClick={save} loading={busy} disabled={!edit?.statement?.trim()}>Save</Button></>}>
        {edit && (
          <div className="flex flex-col gap-4">
            <Field label="Statement"><Textarea value={edit.statement ?? ""} onChange={(e) => setEdit({ ...edit, statement: e.target.value })} maxLength={400} placeholder="At least 30 local cafés will stock it within six months" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Category"><Select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
              <Field label="Status"><Select value={edit.provenance} onChange={(e) => setEdit({ ...edit, provenance: e.target.value as A["provenance"] })}><option value="assumption">Assumption</option><option value="verified">Verified</option></Select></Field>
            </div>
            <Field label="Evidence" hint={edit.provenance === "verified" ? "Required to mark it verified" : "Optional"}><Input value={edit.evidence ?? ""} onChange={(e) => setEdit({ ...edit, evidence: e.target.value })} maxLength={600} placeholder="Interviews on 4 March, quote from supplier…" /></Field>
            <Field label={`Confidence: ${edit.confidence ?? 50}%`}><input type="range" min={0} max={100} step={5} value={edit.confidence ?? 50} onChange={(e) => setEdit({ ...edit, confidence: Number(e.target.value) })} className="accent-[var(--spruce)]" /></Field>
          </div>
        )}
      </Dialog>
    </Section>
  );
}
