import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";
import { track } from "@/lib/server/analytics";

/** The blueprint and signed (7-day) download links for its package. */
export const GET = route({ action: "project.read" }, async ({ principal, params, req }) => {
  const b = await wsTx(principal, "app_blueprint", (tx) => blueprint.getBlueprint(tx, params.id));
  const links = await blueprint.packageLinks(b.package, b.title);
  if (req.nextUrl.searchParams.get("download")) track(principal.userId, "pdf_downloaded", { kind: b.kind });
  return { ...b, links };
});
