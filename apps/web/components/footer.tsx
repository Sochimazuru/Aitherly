import Link from "next/link";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";
import { FullWidthDivider } from "@/components/full-width-divider";
import { SocialIcons } from "@/components/site/social-links";

/** Public footer (Efferd footer-2 adapted). Only real routes and the owner-supplied social accounts. */
export function Footer() {
  return (
    <footer className={cn("relative mx-auto max-w-6xl lg:border-x", "bg-[radial-gradient(35%_80%_at_15%_0%,rgb(111_181_154/0.10),transparent)]")}>
      <FullWidthDivider position="top" />
      <div className="grid grid-cols-6 gap-8 px-5 py-12 sm:px-8">
        <div className="col-span-6 flex flex-col gap-4 lg:col-span-3">
          <Link className="w-max text-foreground" href="/" aria-label="Aitherly home"><Logo size={24} /></Link>
          <p className="max-w-sm text-balance text-muted-foreground text-sm leading-relaxed">Every great video has a plan. Now you can see it.</p>
          <SocialIcons className="-ml-2.5" />
        </div>
        {COLUMNS.map((col) => (
          <nav aria-label={col.title} className="col-span-3 flex min-w-0 flex-col gap-2.5 sm:col-span-2 lg:col-span-1" key={col.title}>
            <span className="text-muted-foreground text-xs uppercase tracking-[0.12em]">{col.title}</span>
            {col.links.map(({ href, title }) => (
              <Link className="text-sm text-foreground/80 transition-colors hover:text-foreground" href={href} key={href}>{title}</Link>
            ))}
          </nav>
        ))}
      </div>
      <FullWidthDivider />
      <div className="flex flex-col gap-2 px-5 py-5 text-center text-[12.5px] text-muted-foreground sm:px-8" data-testid="footer-legal">
        <p>Aitherly Blueprint studies video structure for learning and remaking with your own materials. It does not host, copy or redistribute third-party content.</p>
        <p>Powered by open-source video analysis: <a className="underline underline-offset-4" href="https://github.com/JuneYaooo/rea-video" rel="noopener">rea-video</a> (Apache-2.0) and <a className="underline underline-offset-4" href="https://github.com/JuneYaooo/rea-toon" rel="noopener">rea-toon</a> (PolyForm Noncommercial, used by permission) by JuneYaooo. <Link className="underline underline-offset-4" href="/legal#open-source">Attribution</Link></p>
      </div>
      <FullWidthDivider />
      <div className="flex items-center justify-center px-5 py-5">
        {/* Exactly "© 2026 Aitherly" in every environment (owner requirement): no registration or personal details here. */}
        <p className="text-center text-muted-foreground text-sm" data-testid="footer-copyright">© 2026 Aitherly</p>
      </div>
    </footer>
  );
}

const COLUMNS = [
  { title: "Product", links: [
    { title: "How it works", href: "/#how-it-works" },
    { title: "Sample blueprint", href: "/sample" },
    { title: "Pricing", href: "/pricing" },
  ] },
  { title: "Company", links: [
    { title: "Contact", href: "/contact" },
    { title: "FAQ", href: "/faq" },
    { title: "Report content", href: "/legal/acceptable-use#report" },
  ] },
  { title: "Legal", links: [
    { title: "Privacy Policy", href: "/legal/privacy" },
    { title: "Terms & Conditions", href: "/legal/terms" },
    { title: "Acceptable Use", href: "/legal/acceptable-use" },
    { title: "Refund Policy", href: "/legal/refund" },
  ] },
];
