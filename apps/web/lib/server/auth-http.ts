import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { ZodTypeAny, z } from "zod";
import { AppError, SESSION_COOKIE, SESSION_TTL_DAYS } from "@aitherly/core";
import { ensurePlatform } from "@aitherly/platform";
import { errorResponse, json, originOk } from "./api";

/** Request metadata for rate limits and session records. Only a hash of the IP is stored. */
export function reqMeta(req: NextRequest) {
  return { ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null, userAgent: req.headers.get("user-agent") };
}
export const sessionToken = (req: NextRequest) => req.cookies.get(SESSION_COOKIE)?.value ?? null;

/**
 * Session cookie: HttpOnly, SameSite=Lax (OAuth callbacks are top-level GET navigations),
 * Secure on https, 14-day lifetime matching the server-side session.
 */
export function setSession(res: NextResponse, req: NextRequest, s: { token: string; workspaceSlug: string }) {
  const secure = req.nextUrl.protocol === "https:";
  res.cookies.set(SESSION_COOKIE, s.token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_TTL_DAYS * 86400 });
  res.cookies.set("aitherly_ws", s.workspaceSlug, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 90 });
  return res;
}
export const afterSignIn = (s: { onboarded: boolean }, returnTo = "/app") => (s.onboarded ? returnTo : "/app/onboarding");

/** Unauthenticated JSON endpoint: same-origin only, body validated, uniform errors. */
export function publicRoute<S extends ZodTypeAny>(schema: S, fn: (ctx: { req: NextRequest; body: z.infer<S> }) => Promise<NextResponse | unknown>) {
  return async (req: NextRequest) => {
    try {
      await ensurePlatform();
      if (!originOk(req)) throw new AppError("bad_origin", "Cross-site request refused");
      const body = schema.parse(await req.json().catch(() => ({})));
      const out = await fn({ req, body });
      return out instanceof NextResponse ? out : json(out);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Endpoint for a signed-in user's own account (not workspace-scoped). */
export function accountRoute<S extends ZodTypeAny>(schema: S, fn: (ctx: { req: NextRequest; body: z.infer<S>; token: string }) => Promise<NextResponse | unknown>) {
  return publicRoute(schema, async ({ req, body }) => {
    const token = sessionToken(req);
    if (!token) throw new AppError("unauthenticated", "Sign in to continue");
    return fn({ req, body, token });
  });
}
