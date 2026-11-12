import type { NextRequest } from "next/server";
import { AppError, assertCan, resolvePrincipal } from "@aitherly/core";
import { withTx } from "@aitherly/db";
import { getRun, listEvents } from "@aitherly/infra";
import { isTerminal, type RunStatus } from "@aitherly/contracts";
import { authUser, errorResponse } from "@/lib/server/api";

export const dynamic = "force-dynamic";

/**
 * Server-Sent Events over runtime.run_event (ADR-008). Every read is a workspace-scoped
 * transaction under RLS. Reconnection resumes from Last-Event-ID, so no event is missed
 * or repeated. The stream closes shortly after the run reaches a terminal status.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ ws: string; id: string }> }) {
  try {
    const p = await params;
    const user = await authUser(req);
    if (!user) throw new AppError("unauthenticated", "Sign in to continue");
    const { principal } = await resolvePrincipal(user.user_id, p.ws);
    assertCan(principal, "project.read");
    const tx = <T,>(fn: (t: any) => Promise<T>) => withTx({ role: "app_runtime", workspaceId: principal.workspaceId, userId: principal.userId }, fn);
    await tx((t) => getRun(t, p.id));
    let last = Number(req.headers.get("last-event-id") ?? req.nextUrl.searchParams.get("after") ?? 0) || 0;
    const enc = new TextEncoder();
    let closed = false;
    const stream = new ReadableStream({
      async start(controller) {
        const send = (s: string) => { if (!closed) controller.enqueue(enc.encode(s)); };
        send(`retry: 1500\n\n`);
        let terminalSince = 0;
        while (!closed) {
          try {
            const events = await tx((t) => listEvents(t, p.id, last, 200));
            for (const e of events) {
              last = e.id;
              send(`id: ${e.id}\nevent: ${e.type}\ndata: ${JSON.stringify({ ...e.data, at: e.at })}\n\n`);
            }
            if (!events.length) {
              const run = await tx((t) => getRun(t, p.id));
              if (isTerminal(run.status as RunStatus)) {
                terminalSince ||= Date.now();
                if (Date.now() - terminalSince > 1200) { send(`event: end\ndata: {}\n\n`); break; }
              }
              send(`: keep-alive\n\n`);
            }
          } catch {
            break;
          }
          await new Promise((r) => setTimeout(r, 350));
        }
        closed = true;
        try { controller.close(); } catch { /* already closed */ }
      },
      cancel() { closed = true; },
    });
    req.signal.addEventListener("abort", () => { closed = true; });
    return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
  } catch (e) {
    return errorResponse(e);
  }
}
