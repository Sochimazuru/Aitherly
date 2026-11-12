import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design } from "@aitherly/module-design";
/** Download an export. Served as an attachment so nothing renders on the app origin. */
export const GET = route({ action: "project.read" }, async ({ principal, params }) => {
  const x = await wsTx(principal, "app_design", (tx) => design.getExport(tx, params.id));
  const body = x.format === "png" ? Buffer.from(x.body.split(",")[1], "base64") : x.body;
  return new Response(body, { headers: { "Content-Type": x.content_type, "Content-Disposition": `attachment; filename="${x.file_name}"`, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'", "Cache-Control": "no-store" } });
});
