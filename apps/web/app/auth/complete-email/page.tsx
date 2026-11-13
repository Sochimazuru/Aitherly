import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { CompleteEmail } from "./complete-email";

export const metadata: Metadata = { title: "Add your email", robots: { index: false } };

/** Reached when GitHub (or Google) returned no verified email address. */
export default async function Page({ searchParams }: { searchParams: Promise<{ provider?: string }> }) {
  const sp = await searchParams;
  const provider = sp.provider === "google" ? "Google" : "GitHub";
  return <AuthShell><CompleteEmail provider={provider} /></AuthShell>;
}
