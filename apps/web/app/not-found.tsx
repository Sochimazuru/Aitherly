import { ButtonLink, Logo } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-screen place-items-center px-4">
      <div className="flex max-w-md flex-col items-start gap-4 animate-enter">
        <Logo />
        <div className="mono text-sm text-muted">404</div>
        <h1 className="heading-page">This page does not exist here</h1>
        <p className="text-sm text-muted">It may belong to another workspace, or the link is out of date. Aitherly never shows records from a workspace you are not a member of.</p>
        <ButtonLink href="/" variant="primary">Back to my workspace</ButtonLink>
      </div>
    </main>
  );
}
