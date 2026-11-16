import "server-only";
import type { NextRequest } from "next/server";
import { AppError, assertAdminCan, requireAdmin, type AdminPermission, type AdminPrincipal } from "@aitherly/core";
import { authUser, errorResponse, originOk } from "./api";

/**
 * Admin API guard. Every admin endpoint goes through this: same-origin for writes, a signed-in user,
 * a fresh server-side admin check and the specific permission. Anything else answers 404.
 */
export async function adminApi(req: NextRequest, permission: AdminPermission, fn: (a: AdminPrincipal) => Promise<Response>): Promise<Response> {
  try {
    if (req.method !== "GET" && !originOk(req)) throw new AppError("bad_origin", "Cross-site request refused");
    const user = await authUser(req);
    if (!user) throw new AppError("not_found", "Not found");
    const a = await requireAdmin(user.user_id, new URL(req.url).pathname).catch(() => { throw new AppError("not_found", "Not found"); });
    assertAdminCan(a, permission);
    return await fn(a);
  } catch (e) { return errorResponse(e); }
}
