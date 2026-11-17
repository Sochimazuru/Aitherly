"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MagicWand, FileHtml } from "@phosphor-icons/react";
import { Card, CardHeader } from "@/components/ui";
import { Button, Field, Input, Select, Textarea, useToast } from "@/components/ui/client";
import { RunAction } from "@/components/run-action";
import { api } from "@/lib/client/api";

export function GeneratePanel({ ws, spaceId, liveRunId, hasScreens }: { ws: string; spaceId: string; liveRunId: string | null; hasScreens: boolean }) {
  const [prompt, setPrompt] = useState(hasScreens ? "" : "A landing page, a pricing page and a sign up screen");
  const [count, setCount] = useState("3");
  return (
    <div className="card flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-1"><h2 className="heading-section">Generate screens</h2><p className="text-[13px] text-muted">Describe the screens you need. The designer plans them, then draws each one with real copy from your venture brief.</p></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
        <Field label="Description"><Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} maxLength={2000} placeholder="A pricing page and an account dashboard" /></Field>
        <Field label="Screens"><Select value={count} onChange={(e) => setCount(e.target.value)}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
      </div>
      <RunAction ws={ws} endpoint={`/api/v1/w/${ws}/design/spaces/${spaceId}/generate`} body={{ prompt, count: Number(count) }} label="Generate" icon={<MagicWand size={16} />}
        estimate={`Up to ${1 + 4 * Number(count)} credits`} title="Product Designer" disabled={prompt.trim().length < 3} initialRunId={liveRunId} />
    </div>
  );
}

const COLOR_KEYS: [string, string][] = [["background", "Background"], ["surface", "Surface"], ["text", "Text"], ["muted", "Muted text"], ["primary", "Primary"], ["primaryText", "On primary"], ["accent", "Accent"], ["border", "Border"]];

export function TokensEditor({ ws, system, canWrite }: { ws: string; system: { id: string; name: string; version: number; tokens: any }; canWrite: boolean }) {
  const [t, setT] = useState(system.tokens);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function save() {
    setBusy(true);
    try { await api(`/api/v1/w/${ws}/design/systems/${system.id}`, { method: "PUT", body: t }); toast({ tone: "success", text: "Design tokens saved. Every screen in this space uses them." }); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  return (
    <Card>
      <CardHeader title="Design tokens" meta={`${system.name} · version ${system.version}`} actions={canWrite && <Button size="sm" variant="primary" onClick={save} loading={busy} data-testid="save-tokens">Save tokens</Button>} />
      <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[minmax(0,1fr)_220px]">
        <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" data-testid="token-colors">
          {COLOR_KEYS.map(([k, label]) => (
            <ColorToken key={k} label={label} value={t.colors[k]} disabled={!canWrite} onChange={(v) => setT({ ...t, colors: { ...t.colors, [k]: v } })} />
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <Field label="Headings"><Select value={t.fonts.heading} disabled={!canWrite} onChange={(e) => setT({ ...t, fonts: { ...t.fonts, heading: e.target.value } })}>{["Geist", "Manrope", "Georgia", "System"].map((f) => <option key={f}>{f}</option>)}</Select></Field>
          <Field label="Body"><Select value={t.fonts.body} disabled={!canWrite} onChange={(e) => setT({ ...t, fonts: { ...t.fonts, body: e.target.value } })}>{["Geist", "Manrope", "Georgia", "System"].map((f) => <option key={f}>{f}</option>)}</Select></Field>
          <div className="grid min-w-0 grid-cols-2 gap-3 [&>*]:min-w-0">
            <Field label="Radius"><Input type="number" min={0} max={32} value={t.radius} disabled={!canWrite} onChange={(e) => setT({ ...t, radius: Number(e.target.value) })} className="mono" /></Field>
            <Field label="Spacing unit"><Input type="number" min={2} max={12} value={t.spacing} disabled={!canWrite} onChange={(e) => setT({ ...t, spacing: Number(e.target.value) })} className="mono" /></Field>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3" aria-hidden="true">
        <span className="rounded-md px-3 py-1.5 text-[13px] font-semibold" style={{ background: t.colors.primary, color: t.colors.primaryText, borderRadius: t.radius - 2 }}>Primary button</span>
        <span className="rounded-md border px-3 py-1.5 text-[13px]" style={{ background: t.colors.surface, color: t.colors.text, borderColor: t.colors.border, borderRadius: t.radius - 2 }}>Secondary</span>
        <span className="rounded-full px-2 py-0.5 text-[12px] font-semibold" style={{ color: t.colors.accent, background: `${t.colors.accent}1F` }}>Accent badge</span>
        <span className="text-[13px]" style={{ color: t.colors.muted }}>Muted supporting text</span>
      </div>
    </Card>
  );
}

export function ExportAll({ ws, spaceId, screenIds }: { ws: string; spaceId: string; screenIds: string[] }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function run() {
    setBusy(true);
    try {
      const x = await api<{ id: string; file_name: string }>(`/api/v1/w/${ws}/design/spaces/${spaceId}/exports`, { body: { format: "html", screenIds } });
      window.location.href = `/api/v1/w/${ws}/design/exports/${x.id}`;
      toast({ tone: "success", text: `Exported ${x.file_name}` });
      router.refresh();
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  return <Button variant="secondary" onClick={run} loading={busy} data-testid="export-html"><FileHtml size={16} />Export HTML</Button>;
}

/**
 * One colour token: swatch plus an editable hex value, both kept inside the card at any width.
 * The hex field accepts typing; the token updates only when the value is a full #RRGGBB colour.
 */
function ColorToken({ label, value, disabled, onChange }: { label: string; value: string; disabled: boolean; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const valid = /^#[0-9A-F]{6}$/i.test(draft);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="truncate text-[12px] text-muted">{label}</span>
      <span className={`flex min-w-0 items-center gap-2 rounded-lg border bg-surface px-2 py-1.5 ${valid ? "border-line-strong" : "border-danger"}`}>
        <input type="color" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="size-6 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" aria-label={`${label} colour picker`} />
        <input type="text" value={draft} disabled={disabled} maxLength={7} spellCheck={false} aria-label={`${label} hex value`} aria-invalid={!valid}
          onChange={(e) => { const v = e.target.value.toUpperCase(); setDraft(v); if (/^#[0-9A-F]{6}$/.test(v)) onChange(v); }}
          onBlur={() => { if (!valid) setDraft(value); }}
          className="mono w-full min-w-0 bg-transparent text-[12px] text-ink outline-none" />
      </span>
    </div>
  );
}
