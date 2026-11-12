"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Provenance, Section } from "@/components/ui";
import { Button, Field, Textarea, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

const FIELDS = [
  { key: "problem", label: "Problem", hint: "What goes wrong today, for whom, how often" },
  { key: "customer", label: "Target customer", hint: "The people who feel it most" },
  { key: "solution", label: "Proposed solution", hint: "What you will offer" },
  { key: "market", label: "Market", hint: "Where you will start" },
  { key: "business_model", label: "Business model", hint: "How it makes money" },
  { key: "differentiation", label: "Why you", hint: "What is different from the alternatives" },
] as const;

export function BriefEditor({ ws, projectId, initial, version, canWrite }: { ws: string; projectId: string; initial: any; version: number; canWrite: boolean }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(FIELDS.map((f) => [f.key, initial?.[f.key] ?? ""])));
  const [saved, setSaved] = useState(v);
  const [busy, setBusy] = useState(false);
  const [ver, setVer] = useState(version);
  const toast = useToast();
  const router = useRouter();
  const dirty = FIELDS.some((f) => v[f.key] !== saved[f.key]);
  async function save() {
    setBusy(true);
    try {
      const r = await api<{ version: number }>(`/api/v1/w/${ws}/projects/${projectId}/brief`, { method: "PUT", body: v });
      setSaved(v); setVer(r.version);
      toast({ tone: "success", text: `Brief saved as version ${r.version}` });
      router.refresh();
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  return (
    <Section title={<span className="flex items-center gap-2">Venture brief <Provenance kind="verified" /></span>}
      description={`Your own words. Every agent reads this first. ${ver ? `Version ${ver}.` : "Not saved yet."}`}
      actions={canWrite && <Button variant="primary" size="sm" onClick={save} loading={busy} disabled={!dirty} data-testid="save-brief">Save brief</Button>}>
      <div className="card grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint}>
            <Textarea name={f.key} value={v[f.key]} readOnly={!canWrite} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} maxLength={2000} rows={3} />
          </Field>
        ))}
      </div>
    </Section>
  );
}
