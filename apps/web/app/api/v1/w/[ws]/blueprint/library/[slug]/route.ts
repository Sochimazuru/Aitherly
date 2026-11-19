import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";

/** A library blueprint: full with Student Pro or a seat; otherwise a preview until unlocked for half a credit. */
export const GET = route({ action: "project.read" }, async ({ principal, params }) => {
  const r = await wsTx(principal, "app_blueprint", (tx) => blueprint.openLibraryItem(tx, principal, params.slug));
  return { ...r, links: r.unlocked ? await blueprint.packageLinks(r.item.package, r.item.title) : {} };
});
export const POST = route({ action: "run.start" }, async ({ principal, params }) => {
  const r = await wsTx(principal, "app_blueprint", (tx) => blueprint.openLibraryItem(tx, principal, params.slug, true));
  return { ...r, links: await blueprint.packageLinks(r.item.package, r.item.title) };
});
