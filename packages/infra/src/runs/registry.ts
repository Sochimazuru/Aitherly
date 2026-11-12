/**
 * In-process registry. The runtime never imports modules: definitions are injected at
 * boot by the platform assembly (database ownership review §2, dependency direction).
 */
import { createHash } from "node:crypto";
import type { AgentDefinition, ToolDefinition } from "./sdk";
import { withTx } from "@aitherly/db";

const g = globalThis as unknown as { __aitherlyRegistry?: { agents: Map<string, AgentDefinition>; tools: Map<string, ToolDefinition> } };
g.__aitherlyRegistry ??= { agents: new Map(), tools: new Map() };
const reg = g.__aitherlyRegistry;

export function registerAgent(a: AgentDefinition) {
  if (a.budget.maxCredits < 0) throw new Error(`invalid budget for ${a.key}`);
  for (const t of a.tools) if (!reg.tools.has(t)) throw new Error(`agent ${a.key} uses unregistered tool ${t}`);
  reg.agents.set(a.key, a);
}
export function registerTool(t: ToolDefinition) { reg.tools.set(t.key, t); }
export function getAgent(key: string) { return reg.agents.get(key); }
export function getTool(key: string) { return reg.tools.get(key); }
export function listAgents() { return [...reg.agents.values()]; }
export function listTools() { return [...reg.tools.values()]; }

export const promptHash = (a: AgentDefinition) => createHash("sha256").update(a.prompt).digest("hex").slice(0, 16);

/** Deploy-time mirror into runtime.agent_version (idempotent). */
export async function syncAgentVersions() {
  await withTx({ role: "app_runtime" }, async (tx) => {
    for (const a of reg.agents.values()) {
      await tx.query(
        `INSERT INTO runtime.agent_version(key, version, module, display_name, strategy, startable_via, prompt_hash)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (key, version) DO UPDATE SET display_name = EXCLUDED.display_name, strategy = EXCLUDED.strategy,
           startable_via = EXCLUDED.startable_via, prompt_hash = EXCLUDED.prompt_hash`,
        [a.key, a.version, a.module, a.displayName, a.strategy, a.startableVia, promptHash(a)]);
    }
  });
}
