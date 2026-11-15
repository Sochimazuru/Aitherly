import Link from "next/link";
import { Logo } from "@/components/ui";
import { SOLUTIONS } from "./nav-data";
import { SocialIcons } from "./social-links";
import { deploymentStatus } from "@/lib/server/site-facts";

export function SiteFooter() {
  const status = deploymentStatus();
  const cols = [
    { title: "Product", links: [{ href: "/product", label: "Overview" }, { href: "/how-it-works", label: "How it works" }, { href: "/pricing", label: "Pricing" }] },
    { title: "Solutions", links: SOLUTIONS.map((s) => ({ href: s.href, label: s.label })) },
    { title: "Company", links: [{ href: "/about", label: "About" }, { href: "/faq", label: "FAQ" }, { href: "/contact", label: "Contact" }, { href: "/login", label: "Sign in" }, { href: "/legal/privacy", label: "Privacy" }, { href: "/legal/terms", label: "Terms" }] },
  ];
  return (
    <footer className="border-t border-white/[0.06] bg-paper">
      <div className="mx-auto grid max-w-[1320px] gap-10 px-5 py-14 sm:px-8 lg:px-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="flex max-w-xs flex-col gap-4">
          <Link href="/" className="text-white" aria-label="Aitherly home"><Logo size={22} /></Link>
          <p className="text-[13px] leading-5 text-muted">One connected workspace to validate an idea, design the product, coordinate AI workers and reach your first customers.</p>
          {status.line && <p className="text-[12px] text-faint">{status.line}</p>}
          <SocialIcons className="-ml-2.5" />
        </div>
        {cols.map((c) => (
          <nav key={c.title} aria-label={c.title} className="flex flex-col gap-3">
            <span className="text-[12px] font-medium uppercase tracking-[0.08em] text-faint">{c.title}</span>
            {c.links.map((l) => <Link key={l.href} href={l.href} className="text-[13.5px] text-white/70 transition-colors hover:text-white">{l.label}</Link>)}
          </nav>
        ))}
      </div>
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-5 text-[12px] text-faint sm:px-8 lg:px-12">
        {/* Exactly "© 2026 Aitherly" in every environment: no company registration, personal details or stage suffix (owner requirement). The operator identity lives in the legal pages' content. */}
        <span data-testid="footer-copyright">© 2026 Aitherly</span><span>Every claim in the product is labelled: verified, assumption, simulated, AI generated or calculated.</span>
      </div>
    </footer>
  );
}
