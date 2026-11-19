import { NextRequest, NextResponse } from "next/server";
import { env } from "@aitherly/config";
import { blueprintStorage } from "@aitherly/module-blueprint";

/** Development and tests only (BLUEPRINT_STORAGE=local): signed PUT/GET for the local storage directory. Disabled in production. */
function allowed(req: NextRequest) {
  const e = env();
  if (e.BLUEPRINT_STORAGE !== "local" || e.AITHERLY_ENV === "production") return null;
  const q = req.nextUrl.searchParams;
  const bucket = q.get("bucket") ?? "", path = q.get("path") ?? "", exp = Number(q.get("exp")), sig = q.get("sig") ?? "";
  if (!["videos-inbox", "packages"].includes(bucket) || !blueprintStorage.verifyLocalSignature(bucket, path, exp, sig)) return null;
  return { bucket, path };
}
export async function PUT(req: NextRequest) {
  const a = allowed(req); if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  await blueprintStorage.localPut(a.bucket, a.path, new Uint8Array(await req.arrayBuffer()));
  return NextResponse.json({ ok: true });
}
export async function GET(req: NextRequest) {
  const a = allowed(req); if (!a) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try { return new NextResponse(new Uint8Array(await blueprintStorage.localGet(a.bucket, a.path)), { headers: { "content-disposition": "attachment" } }); }
  catch { return NextResponse.json({ error: "not found" }, { status: 404 }); }
}
