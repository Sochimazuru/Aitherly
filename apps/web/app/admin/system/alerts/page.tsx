import Link from "next/link";
import { PageTitle, Panel, DataTable, StatusPill, Note, fmt } from "@/components/admin/kit";
import { AlertRuleForm } from "@/components/admin/actions";
import { adminPage, adminRead } from "@/lib/server/admin";
import { evaluateAlerts } from "@/lib/server/admin-alerts";

export const metadata = { title: "Alerts" };

export default async function Alerts() {
  const a = await adminPage("view");
  const h = await adminRead(a, "alerts", (tx, api) => api.health(tx));
  const rows = evaluateAlerts(h);
  const can = a.permissions.has("manage_alerts");
  return (
    <>
      <PageTitle title="Alerts" description={`Early warnings computed from live data each time the console loads. ${rows.filter((r) => r.firing).length} firing now.`} />
      <div className="overflow-hidden rounded-xl border"><Panel flush>
        <DataTable rows={rows} rowKey={(r) => r.key} minWidth={920} columns={[
          { key: "l", label: "Alert", render: (r) => <span className="font-medium">{r.label}</span> },
          { key: "s", label: "State", render: (r) => (!r.enabled ? <StatusPill status="off" /> : r.firing ? <StatusPill status="failed" /> : <StatusPill status={r.value == null ? "no data" : "ok"} />) },
          { key: "v", label: "Current", render: (r) => <Link href={r.href} className="text-xs text-muted-foreground hover:underline">{r.detail}</Link> },
          { key: "t", label: "Threshold", render: (r) => (can ? <AlertRuleForm k={r.key} threshold={r.threshold} enabled={r.enabled} unit={r.unit} /> : `${r.threshold} ${r.unit}`) },
          { key: "u", label: "Changed", render: (r) => <span className="text-xs text-muted-foreground">{fmt.date(r.updated_at)}</span> },
        ]} />
      </Panel></div>
      <Note>Rates need a minimum sample (5 payments, 10 runs, 10 sign-ups) before they can fire, so a single failure does not raise an alarm. Alerts show here and on the executive overview; no external notification service is connected, so nothing is emailed or posted elsewhere. Every threshold change is audited.</Note>
    </>
  );
}
