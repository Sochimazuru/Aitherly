import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z, type ZodTypeAny } from "zod";
import { env } from "@aitherly/config";
import { AppError, assertCan, resolvePrincipal, resolveSession, SESSION_COOKIE, type Action, type Principal, type SessionUser } from "@aitherly/core";
import { pgCode, PG } from "@aitherly/db";
import { ensurePlatform } from "@aitherly/platform";
import { redactSecrets } from "@aitherly/infra";

type Params = Record<string, string>;
interface Ctx<B> { req: NextRequest; params: Params; user: SessionUser; principal: Principal; body: B; idempotencyKey: string | null }

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function errorResponse(e: unknown) {
  if (e instanceof AppError) return json(e.toJSON(), e.status);
  if (e instanceof z.ZodError) return json({ error: { code: "validation_failed", message: "Some fields are invalid", details: e.flatten() } }, 422);
  const code = pgCode(e);
  if (code === PG.foreignKeyViolation) return json({ error: { code: "not_found", message: "A referenced record does not exist in this workspace" } }, 404);
  if (code === PG.uniqueViolation) return json({ error: { code: "conflict", message: "That already exists" } }, 409);
  if (code === "22P02") return json({ error: { code: "not_found", message: "Not found" } }, 404);
  console.error("[api]", redactSecrets(String((e as Error)?.stack ?? e)));
  return json({ error: { code: "internal", message: "Something went wrong on our side. Try again." } }, 500);
}

/** CSRF defence for cookie-authenticated mutations: same-origin requests only. */
export function originOk(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") === "same-origin";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try { return new URL(origin).host === host || new URL(origin).origin === env().WEB_URL; } catch { return false; }
}

export async function authUser(req: NextRequest) {
  return resolveSession(req.cookies.get(SESSION_COOKIE)?.value);
}

/**
 * Route wrapper: authentication, CSRF origin check, workspace principal resolution
 * (server-side, from memberships), declared authorization action, body validation and
 * uniform error mapping. Every workspace route declares the action it performs.
 */
export function route<S extends ZodTypeAny | undefined = undefined>(
  opts: { action: Action; body?: S },
  fn: (ctx: Ctx<S extends ZodTypeAny ? z.infer<S> : undefined>) => Promise<Response | unknown>,
) {
  return async (req: NextRequest, { params }: { params: Promise<Params> }) => {
    try {
      await ensurePlatform();
      const p = await params;
      if (MUTATING.has(req.method) && !originOk(req)) throw new AppError("bad_origin", "Cross-site request refused");
      const user = await authUser(req);
      if (!user) throw new AppError("unauthenticated", "Sign in to continue");
      const { principal } = await resolvePrincipal(user.user_id, p.ws);
      assertCan(principal, opts.action);
      let body: any = undefined;
      if (opts.body) {
        const raw = await req.json().catch(() => { throw new AppError("validation_failed", "Request body must be JSON"); });
        body = (opts.body as ZodTypeAny).parse(raw);
      }
      const key = req.headers.get("idempotency-key");
      if (key && !/^[A-Za-z0-9_-]{8,80}$/.test(key)) throw new AppError("validation_failed", "Invalid Idempotency-Key");
      const out = await fn({ req, params: p, user, principal, body, idempotencyKey: key });
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Routes that start runs or spend credits require an Idempotency-Key (api-contracts §1). */
export function requireIdem(key: string | null) {
  if (!key) throw new AppError("validation_failed", "Idempotency-Key header is required");
  return key;
}

export { errorResponse };
