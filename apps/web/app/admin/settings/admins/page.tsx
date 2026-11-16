import { ADMIN_ROLES, ADMIN_PERMISSIONS, adminEmails } from "@aitherly/core";
import { PageTitle, Panel, DataTable, StatusPill, Note } from "@/components/admin/kit";
import { adminPage } from "@/lib/server/admin";

export const metadata = { title: "Admins and permissions" };
const LABEL: Record<string, string> = { view: "See dashboards", view_people: "See user and workspace records", export: "Download reports", manage_users: "Suspend and restore accounts", adjust_credits: "Adjust credit balances", manage_alerts: "Change alert thresholds", view_finance: "See payments and subscriptions", view_diagnostics: "See technical run details and test providers" };

export default async function Admins() {
  const a = await adminPage("view");
  const owners = [...adminEmails()];
  return (
    <>
      <PageTitle title="Admins and permissions" description="Who can open this console and what each role may do. Access is granted only through server configuration; there is no sign-up or invitation page for admin access." />
      <div className="overflow-hidden rounded-xl border"><Panel title="Administrators" flush>
        <DataTable rows={owners} rowKey={(e) => e} minWidth={520} columns={[
          { key: "e", label: "Account", render: (e) => <span className="flex items-center gap-2">{e}{e === a.email.toLowerCase() && <span className="text-xs text-muted-foreground">(you)</span>}</span> },
          { key: "r", label: "Role", render: () => <StatusPill status="owner" /> },
          { key: "s", label: "Requirements", render: () => <span className="text-xs text-muted-foreground">Verified email, not a demo account, not suspended</span> },
        ]} />
      </Panel></div>
      <div className="overflow-hidden rounded-xl border"><Panel title="Roles" description="Only Owner is assigned today. The others are defined so support, finance and operations staff can be added later with narrower access." flush>
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13px]">
          <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-4 py-2 font-medium">Permission</th>{Object.keys(ADMIN_ROLES).map((r) => <th key={r} className="px-2 text-center font-medium capitalize">{r}</th>)}</tr></thead>
          <tbody>{ADMIN_PERMISSIONS.map((p) => <tr key={p} className="border-b last:border-0"><td className="px-4 py-2">{LABEL[p]}</td>{Object.values(ADMIN_ROLES).map((perms, i) => <td key={i} className="px-2 text-center">{perms.includes(p) ? <span className="text-spruce">✓</span> : <span className="text-muted-foreground">–</span>}</td>)}</tr>)}</tbody>
        </table></div>
      </Panel></div>
      <Note>To add or remove an administrator, change ADMIN_EMAILS on the web service in the hosting dashboard and redeploy. The person signs in with their normal Aitherly account; failed attempts by signed-in non-admins are recorded as admin.access_denied in the audit log.</Note>
    </>
  );
}
