import { redirect } from "next/navigation";
import { listUserWorkspaces } from "@aitherly/core";
import { getUser } from "@/lib/server/auth";

export default async function Home() {
  const u = await getUser();
  if (!u) redirect("/login");
  const ws = await listUserWorkspaces(u.user_id);
  if (!ws.length) redirect("/login");
  redirect(ws[0].onboarded_at ? `/w/${ws[0].slug}` : `/w/${ws[0].slug}/onboarding`);
}
