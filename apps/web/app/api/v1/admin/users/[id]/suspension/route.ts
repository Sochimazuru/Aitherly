import type { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, admin, adminEmails, adminTx } from "@aitherly/core";
import { json } from "@/lib/server/api";
import { adminApi } from "@/lib/server/admin-api";

/** Suspends or restores an account. Suspension revokes every session; both are audited in the database function. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return adminApi(req, "manage_users", async (a) => {
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("not_found", "Not found");
    const b = z.object({ suspend: z.boolean(), reason: z.string().trim().min(3).max(300) }).parse(await req.json());
    const ok = await adminTx(a, "user_suspension", id, async (tx) => {
      if (b.suspend) {
        const d = await admin.userDetail(tx, id);
        if (!d) throw new AppError("not_found", "Not found");
        if (adminEmails().has(String(d.account.email).toLowerCase())) throw new AppError("forbidden", "Administrator accounts cannot be suspended here.");
      }
      return admin.setSuspended(tx, a.userId, id, b.suspend, b.reason);
    });
    if (!ok) throw new AppError("conflict", b.suspend ? "This account is already suspended, or it is your own." : "This account is not suspended.");
    return json({ ok: true });
  });
}
