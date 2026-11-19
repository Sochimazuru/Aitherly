import { redirect } from "next/navigation";
import { listUserWorkspaces } from "@aitherly/core";
import { getUser } from "@/lib/server/auth";

/** Reached only when no workspace is selected yet: pick the user's first workspace, then continue to the dashboard. */
export default async function DashboardEntry({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  const target = `/dashboard${path?.length ? `/${path.join("/")}` : ""}`;
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(target)}`);
  const ws = await listUserWorkspaces(user.user_id);
  if (!ws.length) redirect("/login");
  redirect(`/api/v1/workspaces/select?slug=${ws[0].slug}&next=${encodeURIComponent(target)}`);
}
