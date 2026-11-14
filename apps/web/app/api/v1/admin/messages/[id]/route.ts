import type { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, admin, adminTx, requireAdmin } from "@aitherly/core";
import { authUser, errorResponse, json, originOk } from "@/lib/server/api";

/** Sets a contact message's status. Admin only (checked on the server); recorded in the audit log. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!originOk(req)) throw new AppError("bad_origin", "Cross-site request refused");
    const user = await authUser(req);
    if (!user) throw new AppError("not_found", "Not found");
    const a = await requireAdmin(user.user_id).catch(() => { throw new AppError("not_found", "Not found"); });
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("not_found", "Not found");
    const b = z.object({ status: z.enum(["new", "read", "archived"]) }).parse(await req.json());
    const ok = await adminTx(a, "contact_view", id, (tx) => admin.setMessageStatus(tx, a.userId, id, b.status));
    if (!ok) throw new AppError("not_found", "Not found");
    return json({ ok: true });
  } catch (e) { return errorResponse(e); }
}
