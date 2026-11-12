"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X, Warning } from "@phosphor-icons/react";
import { analyseNumbers, sensitivity, numbersToJson } from "@aitherly/module-founder/client";
import { Card, CardHeader, Provenance, cx } from "@/components/ui";
import { Button, Field, Input, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

type Item = { label: string; cost: number | string };
interface Spec { business: string; unit: string; price: number | string; variable: Item[]; fixed_monthly: Item[]; startup: Item[]; days_per_month: number | string; capacity_per_day: number | string | null; plan_per_day: number | string; ramp_per_day: (number | string)[] }

const EMPTY: Spec = { business: "", unit: "order", price: 20, variable: [{ label: "Materials", cost: 4 }], fixed_monthly: [{ label: "Rent", cost: 1500 }], startup: [{ label: "Equipment", cost: 5000 }], days_per_month: 26, capacity_per_day: 80, plan_per_day: 40, ramp_per_day: Array(12).fill("") };
const money = (v: number, d = 0) => `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;

function toSpec(s: Spec) {
  const num = (v: unknown) => (v === "" || v === null || v === undefined ? undefined : Number(v));
  const ramp = s.ramp_per_day.map(num);
  return {
    business: s.business, unit: s.unit || "unit", price: Number(s.price),
    variable: s.variable.filter((i) => i.label.trim()).map((i) => ({ label: i.label, cost: Number(i.cost) || 0 })),
    fixed_monthly: s.fixed_monthly.filter((i) => i.label.trim()).map((i) => ({ label: i.label, cost: Number(i.cost) || 0 })),
    startup: s.startup.filter((i) => i.label.trim()).map((i) => ({ label: i.label, cost: Number(i.cost) || 0 })),
    days_per_month: Number(s.days_per_month) || 30, capacity_per_day: num(s.capacity_per_day) ?? null, plan_per_day: num(s.plan_per_day) ?? 0,
    ...(ramp.every((v) => v !== undefined && !Number.isNaN(v)) ? { ramp_per_day: ramp as number[] } : {}),
  };
}

function Items({ title, items, onChange, disabled }: { title: string; items: Item[]; onChange: (i: Item[]) => void; disabled: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between"><span className="text-[13px] font-medium">{title}</span>{!disabled && <button type="button" onClick={() => onChange([...items, { label: "", cost: "" }])} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] text-muted hover:bg-paper-2 hover:text-ink"><Plus size={12} />Add line</button>}</div>
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_104px_auto] gap-2">
          <Input aria-label={`${title} label`} value={it.label} disabled={disabled} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Label" />
          <Input aria-label={`${title} cost`} type="number" step="0.01" min={0} value={it.cost} disabled={disabled} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))} className="text-right mono" />
          {!disabled && <button type="button" aria-label="Remove line" onClick={() => onChange(items.filter((_, j) => j !== i))} className="rounded-md px-1.5 text-faint hover:bg-paper-2 hover:text-ink"><X size={14} /></button>}
        </div>
      ))}
    </div>
  );
}

export function NumbersEditor({ ws, projectId, initial, version, canWrite }: { ws: string; projectId: string; initial: any; version: number; canWrite: boolean }) {
  const [s, setS] = useState<Spec>(() => initial ? { ...EMPTY, ...initial, ramp_per_day: initial.ramp_per_day ?? Array(12).fill(""), capacity_per_day: initial.capacity_per_day ?? "" } : EMPTY);
  const [ver, setVer] = useState(version);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const [dirty, setDirty] = useState(false);
  useEffect(() => setDirty(true), [s]);
  useEffect(() => setDirty(false), []);
  // Same ported calculator as the server: the preview is computed in the browser, 0 credits.
  const calc = useMemo(() => {
    try { const spec = toSpec(s); const a = numbersToJson(analyseNumbers(spec as any)); return { a, sens: sensitivity(spec as any).map(([n, x]) => [n, numbersToJson(x)] as const), error: null }; }
    catch (e) { return { a: null, sens: [], error: (e as Error).message }; }
  }, [s]);
  async function save() {
    setBusy(true);
    try { const r = await api<{ version: number }>(`/api/v1/w/${ws}/founder/${projectId}/numbers`, { method: "PUT", body: toSpec(s) }); setVer(r.version); setDirty(false); toast({ tone: "success", text: `Numbers saved as version ${r.version}` }); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  const a = calc.a;
  const maxAbs = a ? Math.max(1, ...a.months.map((m: any) => Math.abs(m.cumulative))) : 1;
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[440px_minmax(0,1fr)]">
      <Card className="flex flex-col">
        <CardHeader title="Your inputs" meta={ver ? `Saved version ${ver}. Check each cost against a real quote.` : "Not saved yet"} />
        <div className="flex flex-col gap-5 p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Unit you sell"><Input value={s.unit} disabled={!canWrite} onChange={(e) => setS({ ...s, unit: e.target.value })} placeholder="session" /></Field>
            <Field label="Price per unit ($)"><Input type="number" step="0.01" min={0} className="mono" value={s.price} disabled={!canWrite} onChange={(e) => setS({ ...s, price: e.target.value })} /></Field>
          </div>
          <Items title="Variable cost per unit" items={s.variable} disabled={!canWrite} onChange={(variable) => setS({ ...s, variable })} />
          <Items title="Fixed costs per month" items={s.fixed_monthly} disabled={!canWrite} onChange={(fixed_monthly) => setS({ ...s, fixed_monthly })} />
          <Items title="One-off startup costs" items={s.startup} disabled={!canWrite} onChange={(startup) => setS({ ...s, startup })} />
          <div className="grid grid-cols-3 gap-3">
            <Field label="Selling days a month"><Input type="number" min={1} max={31} className="mono" value={s.days_per_month} disabled={!canWrite} onChange={(e) => setS({ ...s, days_per_month: e.target.value })} /></Field>
            <Field label="Planned per day"><Input type="number" min={0} className="mono" value={s.plan_per_day} disabled={!canWrite} onChange={(e) => setS({ ...s, plan_per_day: e.target.value })} /></Field>
            <Field label="Capacity per day"><Input type="number" min={0} className="mono" value={s.capacity_per_day ?? ""} disabled={!canWrite} onChange={(e) => setS({ ...s, capacity_per_day: e.target.value })} /></Field>
          </div>
          <Field label="Ramp: units a day in months 1 to 12" hint="Optional. Leave empty to use the planned volume every month.">
            <div className="grid grid-cols-6 gap-1.5">{s.ramp_per_day.map((v, i) => <Input key={i} aria-label={`Month ${i + 1}`} type="number" min={0} className="mono h-8 px-1.5 text-center text-[12.5px]" value={v} disabled={!canWrite} onChange={(e) => setS({ ...s, ramp_per_day: s.ramp_per_day.map((x, j) => (j === i ? e.target.value : x)) })} />)}</div>
          </Field>
          {canWrite && <Button variant="primary" onClick={save} loading={busy} disabled={!!calc.error || !dirty} data-testid="save-numbers">Save numbers</Button>}
        </div>
      </Card>

      <div className="flex flex-col gap-4">
        {calc.error ? (
          <div className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-soft p-4 text-[13px] text-danger"><Warning size={16} className="mt-0.5" />{calc.error}</div>
        ) : a && (
          <>
            <div className="flex items-center justify-between"><h2 className="heading-section">Results</h2><span className="flex items-center gap-2 caption">Computed in your browser and on the server with the same calculator <Provenance kind="calculated" /></span></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Contribution per " + a.unit, money(a.contribution, 2), `${Math.round(a.contribution_pct * 100)}% of price`],
                ["Margin at plan", `${Math.round(a.margin_at_plan * 100)}%`, `${Math.round(a.plan_per_day)} ${a.unit}s a day`],
                ["Break-even", a.breakeven_per_day == null ? "Never" : `${Math.ceil(a.breakeven_per_day)} / day`, a.capacity_per_day ? `capacity ${a.capacity_per_day}` : "no capacity set"],
                ["Year 1 profit", money(a.year1_profit), a.payback_month ? `paid back in month ${a.payback_month}` : "not paid back in year 1"],
              ].map(([k, v, h]) => (
                <Card key={k} className="flex flex-col gap-1 p-4"><span className="caption">{k}</span><span className="mono text-xl font-semibold tracking-tight">{v}</span><span className="caption">{h}</span></Card>
              ))}
            </div>
            <Card>
              <CardHeader title="Cumulative cash, year 1" meta={`Cash needed before it pays for itself: ${money(a.cash_needed)}`} />
              <div className="p-4">
                <div className="relative flex h-40 items-center gap-1.5" role="img" aria-label="Cumulative cash by month">
                  <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-line-strong" />
                  {a.months.map((m: any) => {
                    const h = (Math.abs(m.cumulative) / maxAbs) * 50;
                    return (
                      <div key={m.month} className="relative flex h-full flex-1 flex-col items-center" title={`Month ${m.month}: ${money(m.cumulative)}`}>
                        <div className={cx("absolute w-full rounded-sm", m.cumulative >= 0 ? "bg-spruce" : "bg-ember/70")} style={m.cumulative >= 0 ? { bottom: "50%", height: `${h}%` } : { top: "50%", height: `${h}%` }} />
                        <span className="mono absolute -bottom-0.5 translate-y-full text-[10px] text-muted">{m.month}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="overflow-x-auto border-t border-line">
                <table className="w-full min-w-[620px] text-[12.5px]">
                  <thead><tr className="text-left text-muted"><th className="px-4 py-2 font-medium">Month</th><th className="px-2 text-right font-medium">Per day</th><th className="px-2 text-right font-medium">Revenue</th><th className="px-2 text-right font-medium">Profit</th><th className="px-4 text-right font-medium">Cumulative</th></tr></thead>
                  <tbody className="mono divide-y divide-line">{a.months.map((m: any) => (
                    <tr key={m.month}><td className="px-4 py-1.5">{m.month}</td><td className="px-2 text-right">{Math.round(m.per_day)}</td><td className="px-2 text-right">{money(m.revenue)}</td><td className={cx("px-2 text-right", m.profit < 0 && "text-ember")}>{money(m.profit)}</td><td className={cx("px-4 text-right", m.cumulative < 0 && "text-ember")}>{money(m.cumulative)}</td></tr>))}</tbody>
                </table>
              </div>
            </Card>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card><CardHeader title="What if" meta="The three changes every plan should survive" />
                <table className="w-full text-[12.5px]"><tbody className="divide-y divide-line">{calc.sens.map(([n, x]) => (
                  <tr key={n}><td className="px-4 py-2">{n}</td><td className="mono px-2 text-right">{Math.round(x.margin_at_plan * 100)}%</td><td className="mono px-2 text-right">{x.breakeven_per_day == null ? "never" : Math.ceil(x.breakeven_per_day)}</td><td className={cx("mono px-4 text-right", x.year1_profit < 0 && "text-ember")}>{money(x.year1_profit)}</td></tr>))}</tbody></table>
                <p className="caption px-4 py-2">Columns: margin at plan, break-even per day, year 1 profit.</p></Card>
              <Card><CardHeader title="Red flags" />
                {a.flags.length ? <ul className="flex flex-col gap-2 p-4 text-[13px] text-ink-2">{a.flags.map((f: string) => <li key={f} className="flex gap-2"><Warning size={15} className="mt-0.5 shrink-0 text-ember" />{f}</li>)}</ul>
                  : <p className="p-4 text-[13px] text-ink-2">No red flags in these numbers. They are only as good as the inputs: check every cost against a real quote.</p>}</Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
