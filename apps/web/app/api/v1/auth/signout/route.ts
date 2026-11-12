import { NextResponse, type NextRequest } from "next/server";
import { signOut, SESSION_COOKIE } from "@aitherly/core";

export async function POST(req: NextRequest) {
  const t = req.cookies.get(SESSION_COOKIE)?.value;
  if (t) await signOut(t).catch(() => {});
  // A plain form post (no script) gets a redirect; the API client gets JSON.
  const form = (req.headers.get("content-type") ?? "").includes("form") || (req.headers.get("accept") ?? "").includes("text/html");
  const res = form ? NextResponse.redirect(new URL("/", req.url), 303) : NextResponse.json({ redirect: "/" });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  res.cookies.set("aitherly_ws", "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
