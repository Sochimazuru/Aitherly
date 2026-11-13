import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui";

/** Centred single-card layout for verification, password reset and sign-up completion pages. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-12">
      <div className="flex w-full max-w-[440px] flex-col gap-8">
        <Link href="/" aria-label="Aitherly home" className="self-center text-ink"><Logo size={24} /></Link>
        <div className="card flex flex-col gap-5 p-6 sm:p-8">{children}</div>
      </div>
    </main>
  );
}
