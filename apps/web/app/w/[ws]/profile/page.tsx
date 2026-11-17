import type { Metadata } from "next";
import { listUserWorkspaces, ROLE_LABEL } from "@aitherly/core";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace } from "@/lib/server/auth";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Profile" };

export default async function Profile({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { user } = await requireWorkspace(ws);
  const workspaces = await listUserWorkspaces(user.user_id);
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader {...intro("profile", { description: user.is_demo ? "This is a demo account: your name and title as your team sees them." : undefined })} />
      <ProfileForm name={user.display_name} title={user.title ?? ""} email={user.email} />
      <Card>
        <CardHeader title="Your workspaces" />
        <ul className="divide-y divide-line">{workspaces.map((w) => <li key={w.workspace_id} className="flex items-center justify-between px-4 py-2.5 text-[13px]"><a href={`/api/v1/workspaces/select?slug=${encodeURIComponent(w.slug)}&next=/app`} className="hover:underline">{w.name}</a><span className="caption">{ROLE_LABEL[w.role]} · {w.plan_key}</span></li>)}</ul>
      </Card>
    </div>
  );
}
