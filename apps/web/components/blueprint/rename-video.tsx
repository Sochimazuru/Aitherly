"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PencilSimple } from "@phosphor-icons/react";
import { Button, Dialog, Field, Input } from "@/components/ui/client";
import { api } from "@/lib/client/api";

/** Rename a video and its blueprint. `compact` shows a pencil icon (blueprint page header) instead of a text button. */
export function RenameVideo({ ws, videoId, title, compact }: { ws: string; videoId: string; title: string; compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(title);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!name.trim()) { setErr("Give the video a name."); return; }
    setBusy(true); setErr(null);
    try { await api(`/api/v1/w/${ws}/blueprint/videos/${videoId}`, { method: "PATCH", body: { title: name.trim() } }); setOpen(false); router.refresh(); }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <>
      {compact
        ? <button type="button" onClick={() => { setName(title); setOpen(true); }} aria-label="Rename" data-testid={`rename-${videoId}`}
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"><PencilSimple size={16} /></button>
        : <Button size="sm" variant="ghost" onClick={() => { setName(title); setOpen(true); }} data-testid={`rename-${videoId}`}>Rename</Button>}
      <Dialog open={open} onClose={() => setOpen(false)} title="Rename this video"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={busy} onClick={() => save()} data-testid="rename-save">Save</Button></>}>
        <form onSubmit={save}><Field label="Name" error={err}><Input autoFocus maxLength={200} value={name} onChange={(e) => setName(e.target.value)} data-testid="rename-input" /></Field></form>
      </Dialog>
    </>
  );
}
