import { NextResponse, type NextRequest } from "next/server";
import { listUserWorkspaces } from "@aitherly/core";
import { authUser } from "@/lib/server/api";

const WS_COOKIE = "aitherly_ws";

/** Selects the active workspace (a cookie read by the /app rewrites) after a membership check. */
export async function GET(req: NextRequest) {
  const user = await authUser(req);
  const next = req.nextUrl.searchParams.get("next") ?? "/dashboard";
  const safeNext = /^\/(app|dashboard)(\/|$|\?)/.test(next) ? next : "/dashboard";
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const slug = req.nextUrl.searchParams.get("slug");
  const ws = (await listUserWorkspaces(user.user_id)).find((w) => w.slug === slug);
  if (!ws) return NextResponse.redirect(new URL("/dashboard", req.url));
  const res = NextResponse.redirect(new URL(safeNext, req.url));
  res.cookies.set(WS_COOKIE, ws.slug, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 90 });
  return res;
}
