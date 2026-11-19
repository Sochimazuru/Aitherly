import { PageTitle, Panel, DataTable, StatusPill, Grid, Stat, fmt } from "@/components/admin/kit";
import { adminPage, adminRead } from "@/lib/server/admin";
import { CopyId } from "@/components/admin/copy-id";

export const metadata = { title: "Workspaces and projects" };

export default async function Workspaces() {
  const a = await adminPage("view_people");
  const { rows, m } = await adminRead(a, "workspaces", async (tx, api) => ({ rows: await api.workspaces(tx, 500), m: await api.modules(tx, { from: new Date(Date.now() - 30 * 864e5), to: new Date() }) }));
  const paid = rows.filter((w: any) => w.subscription && ["active", "non_renewing", "past_due"].includes(w.subscription)).length;
  const active = rows.filter((w: any) => Number(w.credits_30d) > 0).length;
  return (
    <>
      <PageTitle title="Workspaces and projects" description="Every workspace with members, ventures, usage and subscription. Project content is not shown." />
      <Grid>
        <Stat label="Workspaces" value={fmt.int(rows.length)} hint="Latest 500 shown below" />
        <Stat label="Active in 30 days" value={fmt.int(active)} hint="Used credits in the last 30 days" />
        <Stat label="With a paid subscription" value={fmt.int(paid)} />
        <Stat label="Projects" value={fmt.int(m.founder.projects_total)} hint={`${fmt.int(m.founder.projects)} created in 30 days`} />
      </Grid>
      <div className="overflow-hidden rounded-xl border"><Panel flush>
        <DataTable rows={rows} rowKey={(w: any) => w.id} minWidth={860} columns={[
          { key: "n", label: "Workspace", render: (w: any) => <span className="flex flex-col"><span className="font-medium">{w.name}</span><span className="text-xs text-muted-foreground">{w.slug}</span><CopyId id={w.id} /></span> },
          { key: "p", label: "Plan", render: (w: any) => w.plan ?? "–" },
          { key: "s", label: "Subscription", render: (w: any) => (w.subscription ? <StatusPill status={w.subscription} /> : <span className="text-muted-foreground">–</span>) },
          { key: "m", label: "Members", align: "right", render: (w: any) => fmt.int(w.members) },
          { key: "v", label: "Projects", align: "right", render: (w: any) => fmt.int(w.ventures) },
          { key: "c", label: "Credits (30d)", align: "right", render: (w: any) => fmt.int(w.credits_30d) },
          { key: "ai", label: "AI cost (30d)", align: "right", render: (w: any) => fmt.usdMicros(w.ai_cost_usd_micros_30d) },
          { key: "d", label: "Created", render: (w: any) => fmt.date(w.created_at) },
        ]} />
      </Panel></div>
    </>
  );
}
