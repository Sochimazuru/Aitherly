import { z } from "zod";
import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";

/** Delete a video and everything derived from it (files, blueprints, cache entry). */
export const DELETE = route({ action: "project.write" }, async ({ principal, params }) => {
  await wsTx(principal, "app_blueprint", (tx) => blueprint.deleteVideo(tx, principal, params.id));
  return { deleted: true };
});

/** Rename a video (and its blueprints). */
export const PATCH = route({ action: "project.write", body: z.object({ title: z.string().min(1).max(200) }) },
  async ({ principal, params, body }) => wsTx(principal, "app_blueprint", (tx) => blueprint.renameVideo(tx, params.id, body.title)));
