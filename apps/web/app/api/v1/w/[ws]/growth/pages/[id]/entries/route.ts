import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { growth } from "@aitherly/module-growth";
import { startRunIdem } from "@/lib/server/runs";
export const GET = route({ action: "project.read" }, async ({ principal, params, req }) => {
  const rows = await wsTx(principal, "app_growth", (tx) => growth.waitlistEntries(tx, params.id));
  if (req.nextUrl.searchParams.get("format") !== "csv") return rows;
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = ["email,name,status,consented_at,consent", ...rows.map((r: any) => [r.email, r.name, r.status, r.consented_at, r.consent_text].map(esc).join(","))].join("\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="waitlist.csv"`, "Cache-Control": "no-store" } });
});
