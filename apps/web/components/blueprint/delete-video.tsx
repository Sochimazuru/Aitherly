"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Dialog } from "@/components/ui/client";
import { api } from "@/lib/client/api";

/** Delete a video and everything made from it (files, blueprint, cache entry), after a confirmation. */
export function DeleteVideo({ ws, videoId, title }: { ws: string; videoId: string; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function remove() {
    setBusy(true); setErr(null);
    try { await api(`/api/v1/w/${ws}/blueprint/videos/${videoId}`, { method: "DELETE" }); setOpen(false); router.refresh(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)} data-testid={`delete-${videoId}`}>Delete</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Delete this video?"
        description={`“${title || "Untitled video"}”, its blueprint and its package files are deleted. This cannot be undone.`}
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Keep it</Button><Button variant="danger" loading={busy} onClick={remove}>Delete</Button></>}>
        {err && <p className="text-[13px] text-danger" role="alert">{err}</p>}
      </Dialog>
    </>
  );
}
