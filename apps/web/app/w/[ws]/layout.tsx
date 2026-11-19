import { redirect } from "next/navigation";
import { listUserWorkspaces, unreadCount, ROLE_LABEL, billing } from "@aitherly/core";
import { env } from "@aitherly/config";
import { blueprint } from "@aitherly/module-blueprint";
import { PageViews } from "@/components/analytics";
import { Sidebar } from "@/components/shell/sidebar";
import { ToastProvider } from "@/components/ui/client";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export default async function WorkspaceLayout({ children, params }: { children: React.ReactNode; params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { user, principal, workspace } = await requireWorkspace(ws);
  if (!workspace) redirect("/login");
  const [workspaces, notifications, plan, ent] = [
    await listUserWorkspaces(user.user_id),
    await wsTx(principal, "app_core", (tx) => unreadCount(tx, user.user_id)),
    await wsTx(principal, "app_billing", (tx) => billing.currentPlan(tx)),
    await wsTx(principal, "app_blueprint", (tx) => blueprint.entitlements(tx, principal)),
  ];
  return (
    <ToastProvider><div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar
        ws={{ slug: workspace.slug, name: workspace.name, plan: plan.key === "starter" ? "Breakdown (free)" : plan.name, role: ROLE_LABEL[workspace.role] }}
        workspaces={workspaces.map((w) => ({ slug: w.slug, name: w.name, role: ROLE_LABEL[w.role] }))}
        user={{ name: user.display_name, email: user.email }}
        counts={{ approvals: 0, notifications }}
        credits={ent.credits}
        stage={env().AITHERLY_ENV}
        academy={!!ent.seat}
      />
      <PageViews />
      <main id="main" className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-8 sm:py-8">{children}</div>
      </main>
    </div></ToastProvider>
  );
}
