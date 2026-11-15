import type { ReactNode } from "react";
import Link from "next/link";
import { Container, Eyebrow, SiteHeader } from "./marketing";

/** Long-form legal page: one H1, a table of contents, numbered sections, readable line length. */
export function LegalPage({ eyebrow, title, updated, version, notice, sections }: {
  eyebrow: string; title: string; updated: string; version?: string; notice?: ReactNode;
  sections: { id: string; title: string; body: ReactNode }[];
}) {
  return (
    <>
      <SiteHeader />
      <Container className="grid gap-12 pb-24 pt-14 sm:pt-20 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-20">
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <nav aria-label="On this page" className="flex flex-col gap-2 text-[13px]">
            <span className="mb-1 text-[12px] font-medium uppercase tracking-[0.08em] text-faint">On this page</span>
            {sections.map((s, i) => <a key={s.id} href={`#${s.id}`} className="text-white/60 transition-colors hover:text-white">{i + 1}. {s.title}</a>)}
          </nav>
          <nav aria-label="Legal documents" className="mt-8 hidden flex-col gap-2 text-[13px] lg:flex">
            <span className="mb-1 text-[12px] font-medium uppercase tracking-[0.08em] text-faint">Legal</span>
            {LEGAL_DOCS.map((d) => <Link key={d.href} href={d.href} className="text-white/60 transition-colors hover:text-white">{d.title}</Link>)}
          </nav>
        </aside>
        <article className="flex max-w-[72ch] flex-col gap-10">
          <header className="flex flex-col gap-4">
            <Eyebrow>{eyebrow}</Eyebrow>
            <h1 className="text-[2.25rem] font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl">{title}</h1>
            <p className="text-sm text-faint">Effective {updated}{version ? ` · Version ${version}` : ""}</p>
            {notice && <div role="note" className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 text-sm leading-relaxed text-white/80">{notice}</div>}
          </header>
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-28 flex flex-col gap-3">
              <h2 className="text-xl font-semibold tracking-tight text-white">{i + 1}. {s.title}</h2>
              <div className="legal-prose flex flex-col gap-3 text-[15px] leading-relaxed text-muted">{s.body}</div>
            </section>
          ))}
        </article>
      </Container>
    </>
  );
}

/** A working contact channel: the configured business inbox, otherwise the contact form with the right topic. */
export function ContactLine({ email, topic }: { email: string | null; topic: "privacy" | "billing" | "support" }) {
  const label = { privacy: "Privacy", billing: "Billing", support: "Support" }[topic];
  return email
    ? <>email <a className="text-white underline underline-offset-4" href={`mailto:${email}`}>{email}</a> or use the <Link className="text-white underline underline-offset-4" href={`/contact?topic=${topic}`}>contact form</Link></>
    : <>use the <Link className="text-white underline underline-offset-4" href={`/contact?topic=${topic}`}>contact form</Link> and choose “{label}”</>;
}

export const LEGAL_DOCS = [
  { href: "/legal/terms", title: "Terms of Service" },
  { href: "/legal/privacy", title: "Privacy Policy" },
  { href: "/legal/cookies", title: "Cookie Policy" },
  { href: "/legal/ai", title: "AI Use and Output" },
  { href: "/legal/dpa", title: "Data Processing Addendum" },
  { href: "/legal/subprocessors", title: "Subprocessors" },
  { href: "/legal/notice", title: "Legal Notice" },
] as const;

export function Strong({ children }: { children: ReactNode }) { return <strong className="font-medium text-white">{children}</strong>; }

export const List = ({ items }: { items: ReactNode[] }) => (
  <ul className="flex flex-col gap-2 pl-1">{items.map((t, i) => <li key={i} className="flex gap-3"><span aria-hidden="true" className="mt-[0.7em] h-px w-3 shrink-0 bg-white/30" /><span>{t}</span></li>)}</ul>
);
