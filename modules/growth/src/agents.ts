/** Growth agents. Outreach is drafted only; publishing needs approval; nothing is ever sent. */
import { z } from "zod";
import type { AgentDefinition, ToolDefinition } from "@aitherly/infra";
import { artifacts, localHosting, ApprovalRejected } from "@aitherly/infra";
import { env } from "@aitherly/config";
import { getProject, getBrief, notify } from "@aitherly/core";
import { getPage, renderLandingPage, setPageStatus } from "./service";

const publishPageTool: ToolDefinition<{ pageId: string }> = {
  key: "growth.publish_page", module: "growth", title: "Publish landing page", description: "Publishes a landing page with its opt-in form on the local site host.",
  argsSchema: z.object({ pageId: z.string().uuid() }),
  permissions: ["publish"],
  // First publish needs approval; republishing an approved page does not (agent-architecture §5).
  async needsApproval(a, ctx) {
    const page = await ctx.db("app_growth", (tx) => getPage(tx, a.pageId));
    if (!page.artifact_id) return true;
    const art = await ctx.db("app_infra", (tx) => artifacts.getArtifact(tx, page.artifact_id));
    return !art?.published;
  },
  approvalSummary: () => ({ summary: "Publish a landing page with an email opt-in form on the local site host. It becomes reachable at a public URL on this machine." }),
  async execute(a, ctx) {
    const page = await ctx.db("app_growth", (tx) => getPage(tx, a.pageId));
    const project = await ctx.db("app_core", (tx) => getProject(tx, page.project_id));
    const html = renderLandingPage(project.name, { title: page.title, slug: page.slug, content: page.content });
    const res = await ctx.db("app_infra", async (tx) => {
      const id = await artifacts.upsertArtifact(tx, { module: "growth", kind: "landing_page", title: page.title, slug: page.slug, projectId: page.project_id, sourceRef: `landing:${page.id}`, formEnabled: true, userId: ctx.principal.userId });
      const v = await artifacts.publishVersion(tx, id, html, { kind: "agent", id: ctx.run.agentKey });
      return { id, ...v };
    });
    await ctx.db("app_growth", async (tx) => {
      await setPageStatus(tx, page.id, "published", res.id);
      if (res.version === 1) await notify(tx, { kind: "project.milestone", title: `Milestone: ${project.name} is live`, body: `"${page.title}" is published and accepting waitlist sign-ups.`, link: `/projects/${page.project_id}` }, "app_growth");
    });
    return { url: localHosting(env().SITE_HOST_URL, env().SITE_HOST_DOMAIN).publicUrl(res.slug), version: res.version };
  },
};

const saveDraftsTool: ToolDefinition<{ audience: string; channel: string; drafts: { subject: string; body: string }[] }> = {
  key: "growth.save_drafts", module: "growth", title: "Save outreach drafts", description: "Stores drafts for the founder to edit and send personally.",
  argsSchema: z.object({ audience: z.string(), channel: z.enum(["email", "linkedin", "community", "other"]), drafts: z.array(z.object({ subject: z.string(), body: z.string() })).max(5) }),
  permissions: ["write_artifact"],
  async execute(a, ctx) {
    const projectId = ctx.run.projectId!;
    const ids = await ctx.db("app_growth", async (tx) => {
      const out: string[] = [];
      for (const d of a.drafts) {
        const r = await tx.one<{ id: string }>(`INSERT INTO growth.outreach_draft(workspace_id, project_id, audience, channel, subject, body, run_id)
          VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6) RETURNING id`, [projectId, a.audience, a.channel, d.subject, d.body, ctx.run.id]);
        out.push(r.id);
      }
      return out;
    });
    return { ids };
  },
};

export const growthTools = [publishPageTool, saveDraftsTool];

export const pagePublisherAgent: AgentDefinition<{ pageId: string }, { url: string }> = {
  key: "growth.page_publisher", version: 1, module: "growth", displayName: "Landing Page Publisher",
  description: "Publishes a landing page and its opt-in form on the local site host. The first publish waits for an admin approval.",
  capabilities: ["Publish with approval", "Republish"], strategy: "single", startableVia: "module",
  inputSchema: z.object({ pageId: z.string().uuid() }), outputSchema: z.object({ url: z.string() }),
  tools: ["growth.publish_page"], modelTier: "fast", budget: { maxCredits: 0, maxSteps: 3, timeoutSec: 60 }, approvalPolicy: { requireFor: ["publish"] },
  prompt: "page_publisher/v1: publish only after approval.",
  async execute(ctx) {
    await ctx.db("app_growth", (tx) => setPageStatus(tx, ctx.run.input.pageId, "publishing"));
    let r: { url: string; version: number };
    try {
      r = await ctx.tool("growth.publish_page", ctx.run.input);
    } catch (e) {
      // A rejected first publish returns the page to draft (a published page stays published).
      if (e instanceof ApprovalRejected) {
        await ctx.db("app_growth", async (tx) => {
          const p = await getPage(tx, ctx.run.input.pageId);
          if (p.status === "publishing") await setPageStatus(tx, p.id, p.artifact_id ? "published" : "draft");
        });
      }
      throw e;
    }
    await ctx.markUsable();
    await ctx.reply(`Published at ${r.url} (version ${r.version}).`);
    return { url: r.url };
  },
};

export const outreachAgent: AgentDefinition<{ audience: string; channel: "email" | "linkedin" | "community" | "other"; count: number; pageId?: string }, { drafts: number }> = {
  key: "growth.outreach_writer", version: 1, module: "growth", displayName: "Outreach Writer",
  description: "Drafts short, honest outreach messages for you to edit and send yourself. It never sends anything and never looks up contacts.",
  capabilities: ["Draft messages", "Personal tone", "No sending"], strategy: "single", startableVia: "module",
  inputSchema: z.object({ audience: z.string().min(3).max(200), channel: z.enum(["email", "linkedin", "community", "other"]), count: z.number().int().min(1).max(5), pageId: z.string().uuid().optional() }),
  outputSchema: z.object({ drafts: z.number() }),
  tools: ["growth.save_drafts"], modelTier: "standard", budget: { maxCredits: 2, maxSteps: 4, timeoutSec: 60 }, approvalPolicy: { requireFor: ["external_message"] },
  prompt: "outreach_writer/v1: draft only; placeholders for names; ask for advice, never pressure.",
  async execute(ctx) {
    const i = ctx.run.input;
    const p = await ctx.db("app_core", (tx) => getProject(tx, ctx.run.projectId!));
    const b: any = (await ctx.db("app_core", (tx) => getBrief(tx, ctx.run.projectId!))) ?? {};
    let pageUrl: string | null = null;
    if (i.pageId) {
      const page = await ctx.db("app_growth", (tx) => getPage(tx, i.pageId!));
      if (page.status === "published") pageUrl = localHosting(env().SITE_HOST_URL, env().SITE_HOST_DOMAIN).publicUrl(page.slug);
    }
    const r = await ctx.model({ task: "growth.outreach", input: { name: p.name, tagline: p.tagline, customer: b.customer ?? "", problem: b.problem ?? "", audience: i.audience, channel: i.channel, count: i.count, pageUrl }, stream: true, label: "Draft messages" });
    await ctx.tool("growth.save_drafts", { audience: i.audience, channel: i.channel, drafts: r.data.drafts });
    await ctx.markUsable();
    await ctx.reply(`${r.data.drafts.length} draft${r.data.drafts.length === 1 ? "" : "s"} saved. Nothing was sent: copy each one and send it yourself.`);
    return { drafts: r.data.drafts.length };
  },
};

export const landingCopyAgent: AgentDefinition<{ pageId: string }, { headline: string }> = {
  key: "growth.landing_writer", version: 1, module: "growth", displayName: "Landing Page Copywriter",
  description: "Drafts the hero copy of a landing page from your brief. You review it before anything is published.",
  capabilities: ["Hero copy"], strategy: "single", startableVia: "module",
  inputSchema: z.object({ pageId: z.string().uuid() }), outputSchema: z.object({ headline: z.string() }),
  tools: [], modelTier: "standard", budget: { maxCredits: 2, maxSteps: 3, timeoutSec: 60 }, approvalPolicy: { requireFor: [] },
  prompt: "landing_writer/v1: outcome plus audience; specific; no filler words.",
  async execute(ctx) {
    const page = await ctx.db("app_growth", (tx) => getPage(tx, ctx.run.input.pageId));
    const p = await ctx.db("app_core", (tx) => getProject(tx, page.project_id));
    const b: any = (await ctx.db("app_core", (tx) => getBrief(tx, page.project_id))) ?? {};
    const r = await ctx.model({ task: "growth.landing_copy", input: { name: p.name, customer: b.customer ?? "", problem: b.problem ?? "", solution: b.solution ?? "" }, stream: true, label: "Hero copy" });
    await ctx.step("Apply copy to draft", () => ctx.db("app_growth", (tx) => tx.query(
      "UPDATE growth.landing_page SET content = content || $2, updated_at = now() WHERE id = $1", [page.id, JSON.stringify(r.data)])));
    await ctx.markUsable();
    await ctx.reply("Hero copy drafted. Review it in the page editor before publishing.");
    return { headline: r.data.headline };
  },
};

export const growthAgents = [pagePublisherAgent, outreachAgent, landingCopyAgent];
