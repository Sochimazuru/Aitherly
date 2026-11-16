import type { NextRequest } from "next/server";
import { AppError, admin, adminTx } from "@aitherly/core";
import { adminApi } from "@/lib/server/admin-api";
import { agentInfo, parseRange } from "@/lib/server/admin";

/**
 * CSV management reports, aggregated on the server for the chosen period. Each export is written to the
 * audit log with its filters and row count. Cells are escaped against spreadsheet formula injection.
 */
type Rows = Record<string, unknown>[];
const REPORTS = ["users", "revenue", "payments", "subscriptions", "credits", "ai-costs", "agents", "product", "retention", "audit"] as const;
type Report = (typeof REPORTS)[number];

function csv(rows: Rows): string {
  if (!rows.length) return "no_rows\n";
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = v == null ? "" : v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n") + "\n";
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ report: string }> }) {
  const { report } = await params;
  if (!REPORTS.includes(report as Report)) return new Response("Not found", { status: 404 });
  const finance = report === "revenue" || report === "payments" || report === "subscriptions";
  return adminApi(req, "export", async (a) => {
    if (finance && !a.permissions.has("view_finance")) throw new AppError("forbidden", "Your admin role cannot export financial reports.");
    const sp = Object.fromEntries(new URL(req.url).searchParams.entries());
    const r = parseRange(sp);
    const rows: Rows = await adminTx(a, "export", report, async (tx) => {
      let out: Rows = [];
      switch (report as Report) {
        case "users": out = (await admin.userList(tx, { q: sp.q, status: sp.status, plan: sp.plan, from: r.from, to: r.to, limit: 500, offset: 0 }))
          .map(({ total: _t, ...u }) => u); break;
        case "payments": out = (await admin.paymentList(tx, r, { status: sp.status, q: sp.q, limit: 500, offset: 0 })).map(({ total: _t, ...p }) => p); break;
        case "subscriptions": out = await admin.subscriptions(tx, sp.status || null, 1000); break;
        case "revenue": {
          const d = await admin.exec(tx, r);
          out = (d.series ?? []).map((x: any) => ({ day: x.day, revenue_usd: Number(x.revenue_usd_cents) / 100, signups: x.signups, runs: x.runs, runs_failed: x.runs_failed, ai_cost_usd: Number(x.ai_cost_usd_micros) / 1e6 })); break;
        }
        case "credits": {
          const d = await admin.credits(tx, r);
          out = (d.top_consumers ?? []).map((x: any) => ({ workspace: x.name, plan: x.plan, monthly_credits: x.monthly_credits, consumed_in_period: x.consumed, available_now: x.available })); break;
        }
        case "ai-costs": {
          const d = await admin.ai(tx, r);
          out = [
            ...(d.by_model ?? []).map((x: any) => ({ dimension: "model", key: `${x.provider}/${x.model}`, calls: x.calls, tokens_in: x.tokens_in, tokens_out: x.tokens_out, cost_usd: Number(x.cost_usd_micros) / 1e6 })),
            ...(d.by_feature ?? []).map((x: any) => ({ dimension: "feature", key: x.feature, calls: x.calls, tokens_in: "", tokens_out: "", cost_usd: Number(x.cost_usd_micros) / 1e6 })),
            ...(d.by_agent ?? []).map((x: any) => ({ dimension: "agent", key: agentInfo(x.agent_key === "direct" ? null : x.agent_key).name, calls: x.calls, tokens_in: "", tokens_out: "", cost_usd: Number(x.cost_usd_micros) / 1e6 })),
          ]; break;
        }
        case "agents": {
          const d = await admin.agents(tx, r);
          out = (d.by_agent ?? []).map((x: any) => ({ agent: agentInfo(x.agent_key).name, module: agentInfo(x.agent_key).module, runs: x.runs, succeeded: x.succeeded, failed: x.failed, cancelled: x.cancelled, retries: x.retries, avg_ms: x.avg_ms, credits: x.credits, cost_usd: Number(x.cost_usd_micros) / 1e6 })); break;
        }
        case "product": {
          const d = await admin.modules(tx, r);
          out = Object.entries(d).flatMap(([mod, m]) => Object.entries(m as Record<string, unknown>).filter(([, v]) => typeof v !== "object" || v === null).map(([k, v]) => ({ module: mod, metric: k, value: v }))); break;
        }
        case "retention": {
          const d = await admin.growth(tx, r);
          out = (d.retention?.cohorts ?? []).map((c: any) => ({ cohort_week: c.week, users: c.users, week_1: c.weeks[0], week_2: c.weeks[1], week_3: c.weeks[2], week_4: c.weeks[3] })); break;
        }
        case "audit": out = (await admin.auditSearch(tx, { action: sp.action, actor: sp.actor, from: r.from, to: r.to, limit: 500, offset: 0 })).map(({ total: _t, data: _d, ...e }) => e); break;
      }
      await admin.logData(tx, a.userId, "data_export", report, { range: r.key, from: r.from.toISOString(), to: r.to.toISOString(), rows: out.length, filters: { q: sp.q ?? null, status: sp.status ?? null } });
      return out;
    });
    const name = `aitherly-${report}-${r.from.toISOString().slice(0, 10)}-to-${r.to.toISOString().slice(0, 10)}.csv`;
    return new Response(csv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
  });
}
