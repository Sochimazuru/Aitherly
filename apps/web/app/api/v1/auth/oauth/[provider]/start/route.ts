import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@aitherly/core";
import { ensurePlatform } from "@aitherly/platform";
import { sessionToken } from "@/lib/server/auth-http";

/**
 * Begins Google or GitHub sign-in (mode=signin) or account linking (mode=link). State, the PKCE
 * verifier and the nonce live in an encrypted, HttpOnly, 10-minute cookie scoped to the callback.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const mode = req.nextUrl.searchParams.get("mode") === "link" ? "link" : "signin";
  const back = mode === "link" ? "/app/settings/security" : "/login";
  if (provider !== "google" && provider !== "github") return NextResponse.redirect(new URL(`${back}?error=unknown_provider`, req.url));
  try {
    await ensurePlatform();
    const { url, cookie } = await auth.oauthStart(provider, mode, sessionToken(req), req.nextUrl.searchParams.get("returnTo") ?? undefined);
    const res = NextResponse.redirect(url);
    res.cookies.set(auth.OAUTH_COOKIE, cookie, { httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", path: "/api/v1/auth/oauth", maxAge: 600 });
    return res;
  } catch (e) {
    const reason = (e as { details?: { reason?: string } }).details?.reason ?? "oauth_unavailable";
    return NextResponse.redirect(new URL(`${back}?error=${encodeURIComponent(reason)}&provider=${provider}`, req.url));
  }
}
