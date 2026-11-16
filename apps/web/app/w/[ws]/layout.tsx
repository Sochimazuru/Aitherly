import { redirect } from "next/navigation";
import { auth, billing, listProjects, listUserWorkspaces, unreadCount, ROLE_LABEL } from "@aitherly/core";
import { env } from "@aitherly/config";
import { ProductTour } from "@/components/shell/product-tour";
import { PageViews } from "@/components/analytics";
import { pendingApprovalCount } from "@aitherly/infra";
import { Sidebar } from "@/components/shell/sidebar";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export default async function WorkspaceLayout({ children, params }: { children: React.ReactNode; params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { user, principal, workspace } = await requireWorkspace(ws);
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  const [workspaces, approvals, notifications, bal, plan] = [
    await listUserWorkspaces(user.user_id),
    await wsTx(principal, "app_runtime", (tx) => pendingApprovalCount(tx)),
    await wsTx(principal, "app_core", (tx) => unreadCount(tx, user.user_id)),
    await wsTx(principal, "app_billing", (tx) => billing.balance(tx)),
    await wsTx(principal, "app_billing", (tx) => billing.currentPlan(tx)),
  ];
  if (!workspace) redirect("/login");
  const tour = await auth.tourState(user.user_id);
  // New (non-demo) accounts see the tour automatically until they finish or skip it; anyone can replay it from Help.
  const autoTour = !tour.isDemo && (tour.status === "pending" || tour.status === "in_progress");
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar
        ws={{ slug: workspace.slug, name: workspace.name, plan: plan.name, role: ROLE_LABEL[workspace.role] }}
        workspaces={workspaces.map((w) => ({ slug: w.slug, name: w.name, role: ROLE_LABEL[w.role] }))}
        user={{ name: user.display_name, email: user.email }}
        counts={{ approvals, notifications }}
        credits={bal.available}
        stage={env().AITHERLY_ENV}
        projects={projects.map((p: { id: string; name: string }) => ({ id: p.id, name: p.name }))}
      />
      <PageViews />
      <ProductTour autoStart={autoTour} initialStep={tour.status === "in_progress" ? tour.step : 0} />
      <main id="main" className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-8 sm:py-8">{children}</div>
      </main>
    </div>
  );
}
