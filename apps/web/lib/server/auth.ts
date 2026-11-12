import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect, notFound as nextNotFound } from "next/navigation";
import { AppError, resolvePrincipal, resolveSession, SESSION_COOKIE, type Principal, type SessionUser, type WorkspaceSummary } from "@aitherly/core";
import { withTx, type ModuleRole, type Tx } from "@aitherly/db";
import { ensurePlatform } from "@aitherly/platform";

/** Current signed-in user (from the httpOnly session cookie), or null. */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return resolveSession(token);
});

export async function requireUser(): Promise<SessionUser> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

export interface WorkspaceContext { user: SessionUser; principal: Principal; workspace: WorkspaceSummary }

/** Server components: resolve the workspace from the URL among the user's memberships. */
export const requireWorkspace = cache(async (ref: string): Promise<WorkspaceContext> => {
  await ensurePlatform();
  const user = await requireUser();
  try {
    const { principal, workspace } = await resolvePrincipal(user.user_id, ref);
    return { user, principal, workspace };
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") nextNotFound();
    throw e;
  }
});

/** Workspace-scoped transaction for the request principal (RLS context + module role). */
export function wsTx<T>(p: Principal, role: ModuleRole, fn: (tx: Tx) => Promise<T>) {
  return withTx({ role, workspaceId: p.workspaceId, userId: p.userId }, fn);
}

/** Like wsTx, but maps not_found to the Next.js 404 page (for page params). */
export async function wsPage<T>(p: Principal, role: ModuleRole, fn: (tx: Tx) => Promise<T>) {
  try { return await wsTx(p, role, fn); }
  catch (e) { if (e instanceof AppError && e.code === "not_found") nextNotFound(); throw e; }
}
