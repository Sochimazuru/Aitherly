import { NextResponse, type NextRequest } from "next/server";
import { AppError, issueTestIdpCode } from "@aitherly/core";
import { errorResponse, originOk } from "@/lib/server/api";

/**
 * Local test identity provider (development/test only, refused when real credentials exist or
 * demo auth is off). The consent page posts here; we mint a short-lived sealed code bound to the
 * request's state, nonce and PKCE challenge and redirect to the real callback.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  try {
    const { provider } = await ctx.params;
    if (provider !== "google" && provider !== "github") throw new AppError("not_found", "Unknown provider");
    if (!originOk(req)) throw new AppError("bad_origin", "Cross-site request refused");
    const f = await req.formData();
    const s = (k: string) => String(f.get(k) ?? "");
    const code = issueTestIdpCode({
      provider, state: s("state"), nonce: s("nonce"), challenge: s("code_challenge"),
      identity: { subject: s("subject"), email: s("email") || null, emailVerified: s("verified") === "on", name: s("name") || null },
    });
    const back = new URL(`/api/v1/auth/oauth/${provider}/callback`, req.url);
    back.searchParams.set("code", code); back.searchParams.set("state", s("state"));
    return NextResponse.redirect(back, 303);
  } catch (e) { return errorResponse(e); }
}
