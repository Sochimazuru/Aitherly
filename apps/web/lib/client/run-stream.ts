"use client";
import { useEffect, useRef, useState } from "react";

export interface RunEvent { id: number; type: string; data: any }
export interface RunStreamState {
  status: string | null;
  events: RunEvent[];
  partial: Record<number, string>;
  reply: string | null;
  error: { code: string; message: string } | null;
  approval: { approvalId: string; summary: string } | null;
  progress: { done: number; total: number } | null;
  ended: boolean;
  connected: boolean;
}

const TERMINAL = new Set(["succeeded", "failed", "cancelled"]);

/**
 * Live run state over SSE. EventSource reconnects automatically and sends Last-Event-ID,
 * so the server resumes exactly after the last delivered event.
 */
export function useRunStream(ws: string, runId: string | null, onTerminal?: (status: string) => void): RunStreamState {
  const [s, set] = useState<RunStreamState>({ status: null, events: [], partial: {}, reply: null, error: null, approval: null, progress: null, ended: false, connected: false });
  const cb = useRef(onTerminal);
  cb.current = onTerminal;
  useEffect(() => {
    if (!runId) return;
    set({ status: null, events: [], partial: {}, reply: null, error: null, approval: null, progress: null, ended: false, connected: false });
    const es = new EventSource(`/api/v1/w/${ws}/runs/${runId}/events`);
    let fired = false;
    const handle = (type: string) => (e: MessageEvent) => {
      const data = JSON.parse(e.data || "{}");
      const id = Number(e.lastEventId || 0);
      set((prev) => {
        const next = { ...prev, connected: true };
        if (type !== "partial" && type !== "end") next.events = [...prev.events, { id, type, data }];
        if (type === "status") next.status = data.status;
        if (type === "partial") next.partial = { ...prev.partial, [data.seq]: (prev.partial[data.seq] ?? "") + data.delta };
        if (type === "reply" && !data.question) next.reply = data.text;
        if (type === "reply" && data.question) next.reply = data.text;
        if (type === "error") next.error = data;
        if (type === "approval") next.approval = data;
        if (type === "item" && data.kind === "progress") next.progress = data.item;
        if (type === "end") next.ended = true;
        return next;
      });
      if (type === "status" && TERMINAL.has(data.status) && !fired) { fired = true; setTimeout(() => cb.current?.(data.status), 250); }
      if (type === "status" && (data.status === "waiting_approval" || data.status === "waiting_input")) setTimeout(() => cb.current?.(data.status), 250);
      if (type === "end") es.close();
    };
    for (const t of ["status", "log", "partial", "item", "approval", "reply", "error", "step", "end"]) es.addEventListener(t, handle(t) as EventListener);
    es.onopen = () => set((p) => ({ ...p, connected: true }));
    es.onerror = () => set((p) => ({ ...p, connected: false }));
    return () => es.close();
  }, [ws, runId]);
  return s;
}
