import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { getProject } from "@aitherly/core";
import { growth } from "@aitherly/module-growth";
import { PUBLIC_CSP } from "@aitherly/infra/render";

/** Draft preview of a landing page, rendered exactly as the site host will serve it. */
export const GET = route({ action: "project.read" }, async ({ principal, params }) => {
  const page = await wsTx(principal, "app_growth", (tx) => growth.getPage(tx, params.id));
  const project = await wsTx(principal, "app_core", (tx) => getProject(tx, page.project_id));
  const html = growth.renderLandingPage(project.name, { title: page.title, slug: page.slug, content: page.content });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": PUBLIC_CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'").replace("form-action 'self'", "form-action 'none'"), "X-Frame-Options": "SAMEORIGIN", "Cache-Control": "no-store" } });
});
