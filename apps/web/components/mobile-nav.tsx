"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";
import { XIcon, MenuIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Portal, PortalBackdrop } from "@/components/portal";
import { navLinks } from "@/components/header";

/** Mobile and tablet navigation: a full-height panel under the bar, large touch targets, closes on navigation and Escape. */
export function MobileNav({ signedIn = false }: { signedIn?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const path = usePathname();
  React.useEffect(() => setOpen(false), [path]);
  React.useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div className="lg:hidden">
      <Button aria-controls="mobile-menu" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)} size="icon" variant="outline">
        {open ? <XIcon className="size-4.5" /> : <MenuIcon className="size-4.5" />}
      </Button>
      {open && (
        <Portal className="top-16" id="mobile-menu">
          <PortalBackdrop />
          <div className={cn("data-[slot=open]:zoom-in-97 ease-out data-[slot=open]:animate-in", "flex size-full flex-col p-4")} data-slot="open">
            <div className="grid gap-y-1">
              {navLinks.map((link) => (
                <Button asChild className="h-12 justify-start text-base" key={link.href} variant="ghost">
                  <Link href={link.href}>{link.label}</Link>
                </Button>
              ))}
            </div>
            <div className="mt-8 flex flex-col gap-2">
              {signedIn ? (
                <Button asChild className="h-12 w-full"><Link href="/app">Open workspace</Link></Button>
              ) : (
                <>
                  <Button asChild className="h-12 w-full" variant="outline"><Link href="/login">Sign in</Link></Button>
                  <Button asChild className="h-12 w-full"><Link href="/login?mode=new">Start building</Link></Button>
                </>
              )}
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}
