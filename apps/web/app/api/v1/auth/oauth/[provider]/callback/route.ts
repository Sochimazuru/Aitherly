import { NextResponse, type NextRequest } from "next/server";
import { auth, AppError } from "@aitherly/core";
import { ensurePlatform } from "@aitherly/platform";
import { afterSignIn, reqMeta, sessionToken, setSession } from "@/lib/server/auth-http";

/** Provider redirect target. The library validates state, PKCE and (Google) the ID token and nonce. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const txn = req.cookies.get(auth.OAUTH_COOKIE)?.value;
  const clear = (res: NextResponse) => { res.cookies.set(auth.OAUTH_COOKIE, "", { path: "/api/v1/auth/oauth", maxAge: 0 }); return res; };
  if (provider !== "google" && provider !== "github") return clear(NextResponse.redirect(new URL("/login?error=unknown_provider", req.url)));
  try {
    await ensurePlatform();
    const out = await auth.oauthCallback(provider, new URL(req.url), txn, sessionToken(req), reqMeta(req));
    if (out.kind === "linked") return clear(NextResponse.redirect(new URL(`${out.returnTo}?connected=${provider}`, req.url)));
    if (out.kind === "needs_email") {
      const res = clear(NextResponse.redirect(new URL(`/auth/complete-email?provider=${provider}`, req.url)));
      res.cookies.set(auth.OAUTH_PENDING_COOKIE, out.pending, { httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", path: "/", maxAge: 1800 });
      return res;
    }
    return clear(setSession(NextResponse.redirect(new URL(afterSignIn(out.session, out.returnTo), req.url)), req, out.session));
  } catch (e) {
    const err = e instanceof AppError ? e : null;
    const reason = (err?.details as { reason?: string } | undefined)?.reason ?? (err?.code === "conflict" ? "conflict" : "oauth_failed");
    if (!err) console.error(`[auth] ${provider} callback failed: ${(e as Error).name}`);
    const linking = !!sessionToken(req) && !!txn && reason !== "account_exists";
    const target = new URL(linking ? "/app/settings/security" : "/login", req.url);
    target.searchParams.set("error", reason);
    target.searchParams.set("provider", provider);
    if (err && reason !== "oauth_failed") target.searchParams.set("message", err.message.slice(0, 200));
    return clear(NextResponse.redirect(target));
  }
}
