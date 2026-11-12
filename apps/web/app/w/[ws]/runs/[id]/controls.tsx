"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowClockwise, StopCircle, ChatsCircle } from "@phosphor-icons/react";
import { buttonClass } from "@/components/ui";
import { Button, useAction } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function RunControls({ ws, runId, status, canCancel, canRetry, threadId }: { ws: string; runId: string; status: string; canCancel: boolean; canRetry: boolean; threadId: string | null }) {
  const router = useRouter();
  const [cancel, cancelling] = useAction(() => api(`/api/v1/w/${ws}/runs/${runId}/cancel`, { method: "POST" }), { success: "Stop requested", onDone: () => router.refresh() });
  const [retry, retrying] = useAction(() => api<{ runId: string }>(`/api/v1/w/${ws}/runs/${runId}/retry`, { method: "POST", idempotent: true }), { success: "Retry started", onDone: (r) => router.push(`/w/${ws}/runs/${r.runId}`) });
  const live = !["succeeded", "failed", "cancelled"].includes(status);
  return (
    <>
      {threadId && <Link href={`/w/${ws}/agents/threads/${threadId}`} className={buttonClass("ghost", "md")}><ChatsCircle size={16} />Open thread</Link>}
      {live && canCancel && <Button variant="danger" onClick={() => cancel()} loading={cancelling} data-testid="cancel-run"><StopCircle size={16} />Stop run</Button>}
      {!live && status !== "succeeded" && canRetry && <Button variant="secondary" onClick={() => retry()} loading={retrying} data-testid="retry-run"><ArrowClockwise size={16} />Retry</Button>}
    </>
  );
}
