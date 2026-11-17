"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";
import { XIcon, MenuIcon, ChevronDownIcon } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Portal, PortalBackdrop } from "@/components/portal";
import { navLinks, products } from "@/components/header";

/** Mobile and tablet navigation: a full-height panel under the bar, large touch targets, closes on navigation and Escape. */
export function MobileNav({ signedIn = false }: { signedIn?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const toggleRef = React.useRef<HTMLButtonElement>(null);
  const path = usePathname();
  React.useEffect(() => setOpen(false), [path]);
  React.useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); toggleRef.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div className="lg:hidden">
      <Button ref={toggleRef} aria-controls="mobile-menu" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)} size="icon" variant="outline">
        {open ? <XIcon className="size-4.5" /> : <MenuIcon className="size-4.5" />}
      </Button>
      {open && (
        <Portal className="top-16" id="mobile-menu">
          <PortalBackdrop />
          <div role="dialog" aria-modal="true" aria-label="Menu" className={cn("data-[slot=open]:zoom-in-97 ease-out data-[slot=open]:animate-in", "flex size-full flex-col overflow-y-auto p-4 pb-24")} data-slot="open">
            <div className="grid gap-y-1">
              <Collapsible className="group/products">
                <CollapsibleTrigger className="flex h-12 w-full items-center justify-between rounded-md px-4 text-left text-base font-medium hover:bg-accent">
                  Products<ChevronDownIcon className="size-4 transition-transform duration-200 group-data-[state=open]/products:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <ul className="flex flex-col gap-1 py-1 pl-2">
                    {products.map((p) => (
                      <li key={p.href}><Link href={p.href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-secondary">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background"><p.icon className="size-4 text-spruce" /></span>
                        <span className="flex flex-col"><span className="text-[15px] font-medium">{p.label}</span><span className="text-[13px] text-muted-foreground">{p.description}</span></span>
                      </Link></li>
                    ))}
                  </ul>
                </CollapsibleContent>
              </Collapsible>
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
