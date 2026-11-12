import { redirect } from "next/navigation";
import { listUserWorkspaces } from "@aitherly/core";
import { getUser } from "@/lib/server/auth";

/** Reached only when no workspace is selected yet: pick the user's first workspace. */
export default async function AppEntry({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/app/${(path ?? []).join("/")}`)}`);
  const ws = await listUserWorkspaces(user.user_id);
  if (!ws.length) redirect("/login");
  const next = ws[0].onboarded_at ? `/app/${(path ?? []).join("/")}` : "/app/onboarding";
  redirect(`/api/v1/workspaces/select?slug=${ws[0].slug}&next=${encodeURIComponent(next)}`);
}
