import type { Metadata } from "next";
import { can } from "@aitherly/core";
import { growth } from "@aitherly/module-growth";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { WaitlistTable } from "./waitlist-table";

export const metadata: Metadata = { title: "Waitlist" };

export default async function Waitlist({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const entries = await wsTx(principal, "app_growth", (tx) => growth.allWaitlistEntries(tx));
  return (
    <WaitlistTable ws={ws} canWrite={can(principal, "growth.write")}
      entries={entries.map((e: any) => ({ id: e.id, email: e.email, name: e.name, status: e.status, consent: e.consent_text, consented_at: e.consented_at, created_at: e.created_at, page: e.page_title, page_id: e.page_id }))} />
  );
}
