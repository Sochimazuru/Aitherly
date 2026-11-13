import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ConfirmLink } from "./confirm-link";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

/** Email links land here. Nothing happens until the person presses the button (links can be prefetched by mail scanners). */
export default async function Verify({ searchParams }: { searchParams: Promise<{ token?: string; kind?: string }> }) {
  const sp = await searchParams;
  const kind = sp.kind === "email" ? "email" : sp.kind === "oauth" ? "oauth" : "signup";
  return <AuthShell><ConfirmLink token={typeof sp.token === "string" ? sp.token : ""} kind={kind} /></AuthShell>;
}
