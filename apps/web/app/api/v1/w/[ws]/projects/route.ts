import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { ProjectCreateBody } from "@aitherly/contracts";
import { createProject, listProjects } from "@aitherly/core";
export const GET = route({ action: "project.read" }, async ({ principal }) => wsTx(principal, "app_core", (tx) => listProjects(tx)));
export const POST = route({ action: "project.write", body: ProjectCreateBody }, async ({ principal, body }) =>
  json(await wsTx(principal, "app_core", (tx) => createProject(tx, principal, body)), 201));
