import type { NextRequest } from "next/server";
import { z } from "zod";
import { admin, adminTx } from "@aitherly/core";
import { json } from "@/lib/server/api";
import { adminApi } from "@/lib/server/admin-api";

/** Blueprint operations: credit grants, academy settings, library publishing and the abuse queue. Every action is audited. */
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("grant"), workspaceId: z.string().uuid(), delta: z.number().refine((n) => n !== 0 && Math.abs(n) <= 1000 && Number.isInteger(n * 2), "A non-zero multiple of 0.5 up to 1000"), note: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("academy"), workspaceId: z.string().uuid(), seats: z.number().int().min(0).max(10000), cap: z.number().int().min(0).max(100), active: z.boolean() }),
  z.object({ action: z.literal("publish"), blueprintId: z.string().uuid(), slug: z.string().regex(/^[a-z0-9-]{3,80}$/), title: z.string().min(3).max(200), niche: z.string().min(2).max(60), summary: z.string().max(600) }),
  z.object({ action: z.literal("abuse"), id: z.string().uuid(), status: z.enum(["actioned", "dismissed"]), note: z.string().max(2000) }),
]);

export async function POST(req: NextRequest) {
  return adminApi(req, "adjust_credits", async (a) => {
    const b = Body.parse(await req.json());
    switch (b.action) {
      case "grant": return json(await adminTx(a, "blueprint_credits", b.workspaceId, (tx) => admin.bpGrant(tx, a.userId, b.workspaceId, b.delta, b.note)));
      case "academy": await adminTx(a, "academy_settings", b.workspaceId, (tx) => admin.bpSetAcademy(tx, a.userId, b.workspaceId, b.seats, b.cap, b.active)); return json({ ok: true });
      case "publish": return json({ id: await adminTx(a, "library_publish", b.blueprintId, (tx) => admin.bpPublish(tx, a.userId, b.blueprintId, b.slug, b.title, b.niche, b.summary)) });
      case "abuse": await adminTx(a, "abuse_resolve", b.id, (tx) => admin.bpResolveAbuse(tx, a.userId, b.id, b.status, b.note)); return json({ ok: true });
    }
  });
}
