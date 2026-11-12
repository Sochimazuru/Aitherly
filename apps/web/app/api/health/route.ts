import { withTx } from "@aitherly/db";

export async function GET() {
  try {
    await withTx({ role: "app_core" }, (tx) => tx.query("SELECT 1"));
    return Response.json({ ok: true, service: "web", providers: "mock" });
  } catch {
    return Response.json({ ok: false, service: "web", db: "down" }, { status: 503 });
  }
}
