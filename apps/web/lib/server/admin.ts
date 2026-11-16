import "server-only";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { admin, adminTx, assertAdminCan, requireAdmin, type AdminPermission, type AdminPrincipal, type AdminRange } from "@aitherly/core";
import { getAgent } from "@aitherly/infra";
import { getUser } from "./auth";

/**
 * Admin pages: a non-admin (or signed-out visitor) gets a 404 so the area is not revealed.
 * Every page passes the permission it needs; the check runs on the server for every request.
 */
export async function adminPage(permission: AdminPermission = "view"): Promise<AdminPrincipal> {
  const user = await getUser();
  if (!user) notFound();
  const path = (await headers()).get("x-pathname") ?? "/admin";
  let a: AdminPrincipal;
  try { a = await requireAdmin(user.user_id, path); } catch { notFound(); }
  try { assertAdminCan(a, permission); } catch { notFound(); }
  return a;
}

/** Runs an admin read as app_admin; the view is written to the audit log. */
export function adminRead<T>(a: AdminPrincipal, target: string, fn: (tx: Parameters<Parameters<typeof adminTx>[3]>[0], api: typeof admin) => Promise<T>) {
  return adminTx(a, "view", target, (tx) => fn(tx, admin));
}

export const RANGE_PRESETS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "12m", label: "Last 12 months" },
  { key: "custom", label: "Custom range" },
] as const;

export type SearchParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Resolves ?range=… (or ?from=…&to=… for custom) into a half-open interval. Defaults to the last 30 days. */
export function parseRange(sp: SearchParams): AdminRange & { key: string; label: string; days: number } {
  const key = one(sp.range) || "30d";
  const now = new Date();
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  let from: Date; let to = now;
  switch (key) {
    case "today": from = startOfToday; break;
    case "7d": from = new Date(now.getTime() - 7 * 864e5); break;
    case "90d": from = new Date(now.getTime() - 90 * 864e5); break;
    case "12m": from = new Date(now.getTime() - 365 * 864e5); break;
    case "custom": {
      const f = new Date(`${one(sp.from)}T00:00:00Z`); const t = new Date(`${one(sp.to)}T00:00:00Z`);
      if (!isNaN(f.getTime()) && !isNaN(t.getTime()) && f < t && t.getTime() - f.getTime() <= 400 * 864e5) {
        from = f; to = new Date(t.getTime() + 864e5);
        return { key, label: `${one(sp.from)} to ${one(sp.to)}`, from, to, days: Math.round((to.getTime() - from.getTime()) / 864e5) };
      }
      from = new Date(now.getTime() - 30 * 864e5); break;
    }
    default: from = new Date(now.getTime() - 30 * 864e5);
  }
  const preset = RANGE_PRESETS.find((p) => p.key === key) ?? RANGE_PRESETS[2];
  return { key: preset.key === "custom" ? "30d" : preset.key, label: preset.label, from, to, days: Math.max(1, Math.round((to.getTime() - from.getTime()) / 864e5)) };
}

export const sp1 = one;
export function pageParams(sp: SearchParams, size = 50) {
  const page = Math.max(1, Number.parseInt(one(sp.page) || "1", 10) || 1);
  return { page, limit: size, offset: (page - 1) * size };
}

const MODULE_LABEL: Record<string, string> = { founder: "Founder Intelligence", design: "Design Studio", agents: "AI Agents", growth: "Growth" };
/** Customer-facing agent name and responsibility; internal keys stay in the technical details only. */
export function agentInfo(key: string | null | undefined) {
  const a = key ? getAgent(key) : undefined;
  const mod = a?.module ?? (key?.split(".")[0] ?? "");
  return { name: a?.displayName ?? (key ? "Retired agent" : "Direct model call"), description: a?.description ?? "", module: MODULE_LABEL[mod] ?? mod, internal: a?.startableVia === "internal" };
}
export const moduleLabel = (m: string) => MODULE_LABEL[m] ?? m;
const FEATURE_LABEL: Record<string, string> = { unknown: "Unattributed" };
export const featureLabel = (f: string) => FEATURE_LABEL[f] ?? f.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
