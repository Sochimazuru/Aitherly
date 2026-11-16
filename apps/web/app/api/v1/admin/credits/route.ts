import type { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, admin, adminTx } from "@aitherly/core";
import { json } from "@/lib/server/api";
import { adminApi } from "@/lib/server/admin-api";

/**
 * Credit adjustment through the ledger. The database function writes an immutable grant or adjust entry with
 * the reason and the admin's identity, never goes below credits held by running work, and is idempotent per key.
 */
export async function POST(req: NextRequest) {
  return adminApi(req, "adjust_credits", async (a) => {
    const b = z.object({
      workspaceId: z.string().uuid(),
      amount: z.number().int().refine((n) => n !== 0 && Math.abs(n) <= 100000, "Enter a non-zero amount up to 100,000"),
      reason: z.string().trim().min(5).max(200),
      key: z.string().trim().min(8).max(80),
    }).parse(await req.json());
    const applied = await adminTx(a, "credit_adjustment", b.workspaceId, (tx) => admin.adjustCredits(tx, a.userId, b.workspaceId, b.amount, b.reason, `admin:${b.key}`))
      .catch((e: unknown) => { if (String((e as Error)?.message).includes("unknown workspace")) throw new AppError("not_found", "Workspace not found"); throw e; });
    return json({ ok: true, applied });
  });
}
