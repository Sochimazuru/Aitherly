"use client";
/** Sensitive admin actions. Each one asks for a reason, confirms in plain words, and the server records it in the audit log. */
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BanIcon, RotateCcwIcon, CoinsIcon, DownloadIcon } from "lucide-react";
import { api } from "@/lib/client/api";
import { cn } from "@/lib/utils";

const btn = "inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors disabled:opacity-50";

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (fn: () => Promise<string>) => {
    setBusy(true); setMsg(null);
    try { setMsg({ ok: true, text: await fn() }); router.refresh(); }
    catch (e: any) { setMsg({ ok: false, text: e?.message ?? "Something went wrong." }); }
    finally { setBusy(false); }
  };
  return { busy, msg, run };
}
const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => (m ? <p role="status" className={cn("text-xs", m.ok ? "text-spruce" : "text-ember")}>{m.text}</p> : null);

export function SuspendControl({ userId, email, suspended }: { userId: string; email: string; suspended: boolean }) {
  const [open, setOpen] = useState(false); const [reason, setReason] = useState("");
  const { busy, msg, run } = useAction();
  if (!open) return (
    <div className="flex flex-col items-start gap-1.5">
      <button type="button" className={cn(btn, suspended ? "hover:bg-secondary" : "border-ember/40 text-ember hover:bg-ember/10")} onClick={() => setOpen(true)}>
        {suspended ? <><RotateCcwIcon className="size-3.5" />Restore account</> : <><BanIcon className="size-3.5" />Suspend account</>}
      </button>
      <Msg m={msg} />
    </div>
  );
  return (
    <form className="flex w-full max-w-md flex-col gap-2 rounded-lg border p-3" onSubmit={(e) => { e.preventDefault(); run(async () => {
      await api(`/api/v1/admin/users/${userId}/suspension`, { body: { suspend: !suspended, reason } }); setOpen(false); setReason("");
      return suspended ? "Account restored." : "Account suspended and signed out everywhere.";
    }); }}>
      <p className="text-xs text-foreground/85">{suspended ? `Restore ${email}? They will be able to sign in again.` : `Suspend ${email}? They are signed out of every device and cannot sign in until restored. Their data and billing are not changed.`}</p>
      <label className="text-xs text-muted-foreground" htmlFor="suspend-reason">Reason (kept in the audit log)</label>
      <input id="suspend-reason" required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-xs" />
      <div className="flex gap-2">
        <button type="submit" disabled={busy || reason.trim().length < 3} className={cn(btn, suspended ? "bg-spruce text-[#04110c]" : "border-ember bg-ember/15 text-ember")}>{busy ? "Working…" : suspended ? "Confirm restore" : "Confirm suspension"}</button>
        <button type="button" className={cn(btn, "hover:bg-secondary")} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <Msg m={msg} />
    </form>
  );
}

export function CreditAdjust({ workspaceId, workspaceName, available }: { workspaceId: string; workspaceName: string; available: number }) {
  const [open, setOpen] = useState(false); const [amount, setAmount] = useState(""); const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const key = useRef(`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
  const { busy, msg, run } = useAction();
  const n = Number.parseInt(amount, 10);
  const valid = Number.isFinite(n) && n !== 0 && Math.abs(n) <= 100000 && reason.trim().length >= 5;
  if (!open) return <div className="flex flex-col items-start gap-1.5"><button type="button" className={cn(btn, "hover:bg-secondary")} onClick={() => setOpen(true)}><CoinsIcon className="size-3.5" />Adjust credits</button><Msg m={msg} /></div>;
  return (
    <form className="flex w-full max-w-md flex-col gap-2 rounded-lg border p-3" onSubmit={(e) => {
      e.preventDefault();
      if (!confirming) { setConfirming(true); return; }
      run(async () => {
        const r = await api<{ applied: number }>("/api/v1/admin/credits", { body: { workspaceId, amount: n, reason, key: key.current } });
        key.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`; setOpen(false); setConfirming(false); setAmount(""); setReason("");
        return r.applied === 0 ? "Nothing changed (already applied, or no unspent credits to remove)." : `${r.applied > 0 ? "Added" : "Removed"} ${Math.abs(r.applied)} credits. Recorded in the ledger and audit log.`;
      });
    }}>
      <p className="text-xs text-muted-foreground">{workspaceName} · {available} credits available. Positive adds a promotional grant; negative removes unspent credits (never credits held by running work).</p>
      <div className="flex gap-2">
        <input aria-label="Credits (positive or negative)" inputMode="numeric" placeholder="e.g. 50 or -20" value={amount} onChange={(e) => { setAmount(e.target.value); setConfirming(false); }} className="h-8 w-32 rounded-md border bg-background px-2 text-xs" />
        <input aria-label="Reason" placeholder="Reason (required)" value={reason} onChange={(e) => { setReason(e.target.value); setConfirming(false); }} maxLength={200} className="h-8 flex-1 rounded-md border bg-background px-2 text-xs" />
      </div>
      {confirming && <p className="text-xs text-foreground/85">Confirm: {n > 0 ? `add ${n}` : `remove up to ${Math.abs(n)}`} credits {n > 0 ? "to" : "from"} {workspaceName}, reason “{reason.trim()}”.</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !valid} className={cn(btn, confirming ? "bg-spruce text-[#04110c]" : "hover:bg-secondary")}>{busy ? "Working…" : confirming ? "Confirm adjustment" : "Review"}</button>
        <button type="button" className={cn(btn, "hover:bg-secondary")} onClick={() => { setOpen(false); setConfirming(false); }}>Cancel</button>
      </div>
      <Msg m={msg} />
    </form>
  );
}

export function ExportLink({ report, params, label = "Export CSV" }: { report: string; params?: Record<string, string | undefined>; label?: string }) {
  const q = new URLSearchParams(Object.entries(params ?? {}).filter(([, v]) => v) as [string, string][]).toString();
  return <a className={cn(btn, "hover:bg-secondary")} href={`/api/v1/admin/export/${report}${q ? `?${q}` : ""}`} download><DownloadIcon className="size-3.5" />{label}</a>;
}

export function AlertRuleForm({ k, threshold, enabled, unit }: { k: string; threshold: number; enabled: boolean; unit: string }) {
  const [t, setT] = useState(String(threshold)); const [on, setOn] = useState(enabled);
  const { busy, msg, run } = useAction();
  const dirty = Number(t) !== threshold || on !== enabled;
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/api/v1/admin/alerts", { body: { key: k, threshold: Number(t), enabled: on } }); return "Saved."; }); }}>
      <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />On</label>
      <input aria-label="Threshold" type="number" min={0} step="any" value={t} onChange={(e) => setT(e.target.value)} className="h-7 w-20 rounded-md border bg-background px-2 text-xs" />
      <span className="text-xs text-muted-foreground">{unit === "percent" ? "%" : unit === "usd" ? "USD" : ""}</span>
      <button type="submit" disabled={busy || !dirty} className={cn(btn, "h-7 hover:bg-secondary")}>Save</button>
      <Msg m={msg} />
    </form>
  );
}

export function ConnectionTest() {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; error?: string; mode: string; testedAt: string } | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" disabled={busy} className={cn(btn, "hover:bg-secondary")} onClick={async () => {
        setBusy(true);
        try { setRes(await api("/api/v1/admin/ai-test", { body: {} })); } catch (e: any) { setRes({ ok: false, error: e?.message, mode: "?", testedAt: new Date().toISOString() }); } finally { setBusy(false); }
      }}>{busy ? "Testing…" : "Test connection"}</button>
      {res && <p role="status" className={cn("text-xs", res.ok ? "text-spruce" : "text-ember")}>{res.ok ? "Connected: OpenRouter accepted the platform key." : res.error} <span className="text-muted-foreground">({new Date(res.testedAt).toLocaleTimeString()})</span></p>}
    </div>
  );
}
