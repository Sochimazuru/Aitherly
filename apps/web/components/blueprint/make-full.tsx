"use client";
/** On a free breakdown: start the full blueprint for the same video (no re-upload), or go get credits. */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";

const BTN = "inline-flex items-center rounded-lg bg-spruce px-3.5 py-2 text-[13px] font-semibold text-[#0b0d0c] transition-transform active:scale-[0.98] motion-safe:animate-[guide-pulse_2.2s_ease-in-out_infinite] disabled:opacity-60";

export function MakeFullBlueprint({ ws, videoId, canBlueprint, blocked }: { ws: string; videoId: string; canBlueprint: boolean; blocked?: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  // Uploaded files are removed once their breakdown is delivered: say so and send them to upload again.
  if (blocked) return <div className="flex flex-wrap items-center gap-3">
    <Link href="/dashboard" className={BTN} data-testid="make-full">Upload it again for the full blueprint</Link>
    <span className="caption [overflow-wrap:anywhere]">{blocked}</span></div>;
  if (!canBlueprint) return <div className="flex flex-wrap items-center gap-3">
    <Link href="/dashboard/billing" className={BTN} data-testid="make-full">Get credits to make the full blueprint</Link>
    <span className="caption">One credit makes the full blueprint for this video. No need to upload again.</span></div>;
  return <div className="flex flex-wrap items-center gap-3">
    <button type="button" className={BTN} disabled={busy} data-testid="make-full" onClick={async () => {
      setBusy(true); setErr(null);
      try { const job = await api<{ jobId: string }>(`/api/v1/w/${ws}/blueprint/jobs`, { body: { mode: "blueprint", videoId } }); router.push(`/dashboard/jobs/${job.jobId}`); }
      catch (e) { setErr((e as Error).message); setBusy(false); }
    }}>{busy ? "Starting…" : "Make the full blueprint for this video · 1 credit"}</button>
    <span className="caption">No need to upload again.</span>
    {err && <span className="text-[12px] text-danger" role="alert">{err}</span>}
  </div>;
}
