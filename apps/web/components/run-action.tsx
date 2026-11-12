"use client";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/client";
import { useToast } from "@/components/ui/client";
import type { ButtonVariant } from "@/components/ui";
import { api } from "@/lib/client/api";
import { RunLive } from "./run-live";

/** Starts a run through the internal API (Idempotency-Key) and shows it live. */
export function RunAction({ ws, endpoint, body, label, icon, variant = "accent", estimate, title, disabled, disabledReason, initialRunId }: {
  ws: string; endpoint: string; body?: unknown; label: ReactNode; icon?: ReactNode; variant?: ButtonVariant; estimate?: string; title: string; disabled?: boolean; disabledReason?: string; initialRunId?: string | null;
}) {
  const [runId, setRunId] = useState<string | null>(initialRunId ?? null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function start() {
    setBusy(true);
    try {
      const r = await api<{ runId: string }>(endpoint, { body: body ?? {}, idempotent: true });
      setRunId(r.runId);
    } catch (e) {
      toast({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant={variant} onClick={start} loading={busy} disabled={disabled} title={disabled ? disabledReason : undefined}>{icon}{label}</Button>
        {estimate && <span className="caption">{estimate}</span>}
        {disabled && disabledReason && <span className="caption">{disabledReason}</span>}
      </div>
      {runId && <RunLive ws={ws} runId={runId} title={title} compact />}
    </div>
  );
}
