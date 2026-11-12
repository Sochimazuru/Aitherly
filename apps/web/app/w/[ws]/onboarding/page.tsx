import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { billing } from "@aitherly/core";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { OnboardingFlow } from "./flow";

export const metadata: Metadata = { title: "Welcome" };

export default async function Onboarding({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { user, principal, workspace } = await requireWorkspace(ws);
  if (workspace.onboarded_at) redirect(`/w/${ws}`);
  const bal = await wsTx(principal, "app_billing", (tx) => billing.balance(tx));
  return <OnboardingFlow ws={ws} firstName={user.display_name.split(" ")[0]} workspaceName={workspace.name} credits={bal.available} />;
}
