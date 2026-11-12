import { SiteFooter } from "@/components/site/site-footer";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
