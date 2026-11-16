/** Server building blocks for public marketing pages: one visual language across the site. */
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "@/components/icons";
import { cx } from "@/components/ui";
import { getUser } from "@/lib/server/auth";
import { Header } from "@/components/header";
import { Reveal } from "@/components/ui/reveal";

export async function SiteHeader() {
  const signedIn = !!(await getUser());
  return <Header signedIn={signedIn} />;
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="text-[12px] font-medium uppercase tracking-[0.12em] text-faint">{children}</span>;
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-12", className)}>{children}</div>;
}

/** Page opening: eyebrow, one H1, a supporting paragraph and optional actions. */
export function PageIntro({ eyebrow, title, body, actions, aside }: { eyebrow: string; title: ReactNode; body: ReactNode; actions?: ReactNode; aside?: ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b border-white/[0.06]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_100%_at_20%_0%,rgba(255,255,255,0.06),transparent_70%)]" />
      <Container className={cx("relative grid gap-12 pb-16 pt-14 sm:pb-20 sm:pt-20 lg:pb-24", !!aside && "lg:grid-cols-[1.1fr_1fr] lg:items-end")}>
        <div className="flex max-w-2xl flex-col gap-5">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="text-[2.25rem] font-semibold leading-[1.08] tracking-tight text-white [text-wrap:balance] sm:text-5xl lg:text-[3.5rem]">{title}</h1>
          <p className="max-w-xl text-base leading-relaxed text-muted sm:text-lg">{body}</p>
          {actions && <div className="mt-2 flex flex-wrap gap-3">{actions}</div>}
        </div>
        {aside}
      </Container>
    </section>
  );
}

export function PrimaryCta({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="inline-flex items-center rounded-full bg-white px-6 py-3 text-sm font-medium text-black transition-opacity hover:opacity-90 active:scale-[0.98]">{children}</Link>;
}
export function SecondaryCta({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-white/[0.06]">{children}</Link>;
}
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="inline-flex items-center gap-1.5 text-sm font-medium text-white underline-offset-4 hover:underline">{children}<ArrowRight size={14} /></Link>;
}

/** A content band with a heading column and a body column. */
export function Band({ eyebrow, title, body, children, tone = "plain", id }: { eyebrow?: string; title: ReactNode; body?: ReactNode; children?: ReactNode; tone?: "plain" | "raised"; id?: string }) {
  return (
    <section id={id} className={cx(tone === "raised" && "border-y border-white/[0.06] bg-surface")}>
      <Container className="grid gap-10 py-20 lg:grid-cols-[0.9fr_1.3fr] lg:gap-20 lg:py-28">
        <div className="flex flex-col gap-4 lg:sticky lg:top-28 lg:self-start">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h2 className="text-3xl font-semibold leading-[1.15] tracking-tight text-white [text-wrap:balance] sm:text-[2.25rem]">{title}</h2>
          {body && <p className="max-w-md text-base leading-relaxed text-muted">{body}</p>}
        </div>
        <Reveal>{children}</Reveal>
      </Container>
    </section>
  );
}

/** Divided list of short features: title plus one or two sentences. */
export function FeatureList({ items, columns = 2 }: { items: { title: string; body: ReactNode; icon?: React.ComponentType<{ size?: number; className?: string }> }[]; columns?: 1 | 2 }) {
  return (
    <ul className={cx("grid gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.08]", columns === 2 && "sm:grid-cols-2")}>
      {items.map((f) => (
        <li key={f.title} className="flex flex-col gap-2.5 bg-paper p-6 sm:p-7">
          {f.icon && <f.icon size={20} className="mb-1 text-white/70" />}
          <span className="text-[17px] font-semibold text-white">{f.title}</span>
          <span className="text-sm leading-relaxed text-muted">{f.body}</span>
        </li>
      ))}
    </ul>
  );
}

/** Numbered steps (Silkscreen numerals are reserved for these special markers). */
export function Steps({ items }: { items: { title: string; body: ReactNode }[] }) {
  return (
    <ol className="flex flex-col">
      {items.map((s, i) => (
        <li key={s.title} className="grid grid-cols-[3rem_1fr] gap-4 border-t border-white/[0.08] py-7 first:border-t-0 first:pt-0 sm:grid-cols-[4rem_1fr]">
          <span className="metric pt-1 text-[13px] text-faint">{String(i + 1).padStart(2, "0")}</span>
          <div className="flex flex-col gap-2">
            <span className="text-lg font-semibold text-white">{s.title}</span>
            <span className="text-sm leading-relaxed text-muted">{s.body}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Honest boundary statements: what the product does not do. */
export function Boundaries({ title = "What it will not do", items }: { title?: string; items: string[] }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] p-6 sm:p-7">
      <span className="text-sm font-semibold text-white">{title}</span>
      <ul className="mt-4 flex flex-col gap-2.5">
        {items.map((t) => <li key={t} className="flex gap-3 text-sm leading-relaxed text-muted"><span aria-hidden="true" className="mt-2 h-px w-3 shrink-0 bg-white/30" />{t}</li>)}
      </ul>
    </div>
  );
}

export async function ClosingCta({ title = "Start with the idea you already have.", body = "Create your venture workspace and move from idea to validated plan, product design and first customers in one place." }: { title?: string; body?: string }) {
  const signedIn = !!(await getUser());
  return (
    <section className="border-t border-white/[0.06]">
      <Container className="flex flex-col items-start gap-6 py-20 lg:flex-row lg:items-end lg:justify-between lg:py-24">
        <div className="flex max-w-xl flex-col gap-4">
          <h2 className="text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl">{title}</h2>
          <p className="text-base leading-relaxed text-muted">{body}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <PrimaryCta href={signedIn ? "/app" : "/login?mode=new"}>{signedIn ? "Open your workspace" : "Start building"}</PrimaryCta>
          <SecondaryCta href="/contact">Talk to us</SecondaryCta>
        </div>
      </Container>
    </section>
  );
}
