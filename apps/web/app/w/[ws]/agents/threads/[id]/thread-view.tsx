"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PaperPlaneRight, ArrowRight, X, At } from "@phosphor-icons/react";
import { Avatar, Badge, Provenance, StatusPill, cx, timeAgo } from "@/components/ui";
import { Button, Textarea, useToast } from "@/components/ui/client";
import { RunLive } from "@/components/run-live";
import { api } from "@/lib/client/api";

interface Msg { id: string; role: string; body: string; author: string; runId: string | null; at: string; question: boolean }
interface RunInfo { id: string; agent: string; status: string; at: string; credits: number }
interface Handoff { id: string; from: string; to: string; toKey: string; reason: string; status: string }

export function ThreadView({ ws, threadId, kind, messages, runs, handoffs, team, canRun }: { ws: string; threadId: string; kind: string; messages: Msg[]; runs: RunInfo[]; handoffs: Handoff[]; team: { key: string; name: string }[]; canRun: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = useState("");
  const [mention, setMention] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const live = runs.filter((r) => ["queued", "running", "waiting_input", "waiting_approval"].includes(r.status)).at(-1);
  const waiting = live?.status === "waiting_input";
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);

  async function send() {
    setBusy(true);
    try {
      if (waiting && live) await api(`/api/v1/w/${ws}/runs/${live.id}/input`, { body: { message: text } });
      else await api(`/api/v1/w/${ws}/threads/${threadId}/messages`, { body: { text, mention: mention ?? undefined }, idempotent: true });
      setText(""); setMention(null);
      router.refresh();
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  async function handoff(h: Handoff, accept: boolean) {
    try { await api(`/api/v1/w/${ws}/handoffs/${h.id}`, { body: { accept }, idempotent: true }); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  const pendingHandoffs = handoffs.filter((h) => h.status === "pending");

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex min-h-[60vh] flex-col gap-4">
        <ol className="flex flex-col gap-4" aria-label="Messages">
          {messages.map((m) => (
            <li key={m.id} className={cx("flex gap-3 animate-enter", m.role === "user" && "flex-row-reverse")}>
              <Avatar name={m.author || "Agent"} size={30} />
              <div className={cx("flex max-w-[680px] flex-col gap-1", m.role === "user" && "items-end")}>
                <div className="flex items-center gap-2 text-[12px] text-muted"><span className="font-medium text-ink-2">{m.author}</span><span>{timeAgo(m.at)}</span>{m.role === "agent" && <Provenance kind="ai_generated" />}</div>
                <div className={cx("whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-6", m.role === "user" ? "bg-ink text-surface" : m.question ? "border border-amber/40 bg-amber-soft text-ink" : "border border-line bg-surface text-ink-2")}>{m.body}</div>
                {m.runId && m.role === "agent" && <Link href={`/app/runs/${m.runId}`} className="text-[11.5px] text-faint hover:text-ink">View run</Link>}
              </div>
            </li>
          ))}
        </ol>
        {live && <RunLive key={live.id} ws={ws} runId={live.id} title={`${live.agent} is working`} compact onDone={() => router.refresh()} />}
        {pendingHandoffs.map((h) => (
          <div key={h.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] animate-enter">
            <span className="flex items-center gap-1.5 font-medium">{h.from}<ArrowRight size={13} />{h.to}</span>
            <span className="flex-1 text-ink-2">{h.reason}</span>
            {canRun && <div className="flex gap-1.5"><Button size="sm" variant="ghost" onClick={() => handoff(h, false)}><X size={13} />Dismiss</Button><Button size="sm" variant="accent" onClick={() => handoff(h, true)} data-testid="accept-handoff">Hand to {h.to}</Button></div>}
          </div>
        ))}
        <div ref={end} />
        {canRun && (
          <form className="sticky bottom-3 mt-auto flex flex-col gap-2 rounded-2xl border border-line-strong bg-surface p-2.5 shadow-float" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(); }}>
            {waiting && <p className="px-1 text-[12.5px] text-amber">{live?.agent} is waiting for your answer. Your reply resumes the same run.</p>}
            {kind === "team" && !waiting && (
              <div className="flex flex-wrap items-center gap-1.5 px-1" role="group" aria-label="Mention a team member">
                <At size={14} className="text-muted" />
                {team.map((m) => <button key={m.key} type="button" onClick={() => setMention(mention === m.key ? null : m.key)} aria-pressed={mention === m.key}
                  className={cx("rounded-md px-2 py-0.5 text-[12px] transition-colors", mention === m.key ? "bg-spruce text-surface" : "bg-paper-2 text-ink-2 hover:text-ink")}>{m.name}</button>)}
                <span className="caption">{mention ? "goes straight to this member" : "or let the router pick"}</span>
              </div>
            )}
            <div className="flex items-end gap-2">
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={4000} placeholder={waiting ? "Your answer" : "Message the thread"} className="min-h-[44px] border-0 shadow-none focus:ring-0" aria-label="Message"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (text.trim()) send(); } }} data-testid="thread-input" />
              <Button type="submit" variant="primary" loading={busy} disabled={!text.trim() || (!!live && !waiting)} aria-label="Send"><PaperPlaneRight size={16} /></Button>
            </div>
          </form>
        )}
      </div>
      <aside className="flex flex-col gap-3">
        <div className="eyebrow">Runs in this thread</div>
        <ol className="flex flex-col gap-1.5">
          {runs.map((r) => (
            <li key={r.id}><Link href={`/app/runs/${r.id}`} className="flex flex-col gap-1 rounded-lg border border-line bg-surface px-3 py-2 transition-colors hover:border-line-strong">
              <span className="flex items-center justify-between gap-2 text-[13px] font-medium">{r.agent}<StatusPill status={r.status} /></span>
              <span className="caption">{timeAgo(r.at)}{r.credits ? ` · ${r.credits} cr` : ""}</span>
            </Link></li>
          ))}
        </ol>
        {handoffs.some((h) => h.status !== "pending") && <div className="flex flex-col gap-1.5"><div className="eyebrow mt-2">Hand-offs</div>{handoffs.filter((h) => h.status !== "pending").map((h) => <span key={h.id} className="caption">{h.from} → {h.to}: <Badge>{h.status}</Badge></span>)}</div>}
      </aside>
    </div>
  );
}
