import { PageTitle, Panel, Note } from "@/components/admin/kit";
import { RangePicker } from "@/components/admin/range-picker";
import { ExportLink } from "@/components/admin/actions";
import { adminPage, parseRange, sp1, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Reports and exports" };
const REPORTS = [
  { key: "revenue", title: "Revenue", body: "Daily confirmed revenue, sign-ups, runs and AI cost.", finance: true },
  { key: "payments", title: "Payments", body: "Every transaction with status, amount and verification.", finance: true },
  { key: "subscriptions", title: "Subscriptions", body: "Current subscription state for every workspace.", finance: true },
  { key: "users", title: "User growth", body: "Users registered in the period with plan, balance and activity." },
  { key: "credits", title: "Credit consumption", body: "Workspaces by credits consumed against their allowance." },
  { key: "ai-costs", title: "AI expenditure", body: "Spend by model, workflow and specialist." },
  { key: "agents", title: "Agent performance", body: "Runs, success, failures, duration and cost per specialist." },
  { key: "product", title: "Product adoption", body: "Founder Intelligence, Design Studio, Agents and Growth counts." },
  { key: "retention", title: "Retention", body: "Weekly cohorts for the last 8 weeks." },
  { key: "audit", title: "Audit log", body: "Sensitive events in the period (admin context excluded from the file)." },
];

export default async function Reports({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("export");
  const sp = await searchParams; const r = parseRange(sp);
  const params = { range: r.key === "custom" ? "custom" : r.key, from: sp1(sp.from), to: sp1(sp.to) };
  return (
    <>
      <PageTitle title="Reports and exports" description={`CSV reports aggregated on the server for ${r.label.toLowerCase()}. Each download is recorded in the audit log with its filters and row count.`} actions={<RangePicker current={r.key} />} />
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 xl:grid-cols-3">
        {REPORTS.filter((x) => !x.finance || a.permissions.has("view_finance")).map((x) => (
          <Panel key={x.key} title={x.title}><p className="mb-4 text-[13px] text-muted-foreground">{x.body}</p><ExportLink report={x.key} params={params} label="Download CSV" /></Panel>
        ))}
      </div>
      <Note>For a printable summary, open the executive overview and use your browser's Print to PDF; the console is laid out to print cleanly. Exports are capped at 500 rows per file.</Note>
    </>
  );
}
