import type { Metadata } from "next";
import { LegalPage, List } from "@/components/site/legal";
import { COMPANY, EFFECTIVE, LEGAL_VERSIONS } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Cookie Policy", description: "The cookies Aitherly uses: strictly necessary cookies only, no advertising or third-party tracking." };

const COOKIES = [
  { name: "aitherly_session", purpose: "Keeps you signed in. Holds a random token; the server stores only its hash.", duration: "14 days" },
  { name: "aitherly_ws", purpose: "Remembers which workspace you last opened.", duration: "90 days" },
  { name: "aitherly_oauth", purpose: "Protects a Google or GitHub sign-in in progress (state and anti-forgery checks). Encrypted.", duration: "Up to 10 minutes" },
  { name: "aitherly_oauth_pending", purpose: "Holds a provider sign-up in progress while you confirm your email. Encrypted.", duration: "Up to 30 minutes" },
];

export default function CookiesPage() {
  return (
    <LegalPage eyebrow="Legal" title="Cookie Policy" updated={EFFECTIVE} version={LEGAL_VERSIONS.privacy}
      sections={[
        { id: "summary", title: "Summary", body: <p>Aitherly, operated by {COMPANY.name}, uses only cookies that are strictly necessary to sign you in, keep your account secure and remember your workspace. We do not use advertising cookies, third-party analytics or tracking pixels, so there is nothing optional to accept or refuse. If we ever add optional cookies, we will ask for your consent first and let you change your choice at any time.</p> },
        { id: "list", title: "Cookies we set", body: (
          <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-white/[0.03] text-[12px] uppercase tracking-[0.08em] text-faint"><tr><th scope="col" className="px-4 py-3 font-medium">Name</th><th scope="col" className="px-4 py-3 font-medium">Purpose</th><th scope="col" className="px-4 py-3 font-medium">Duration</th></tr></thead>
              <tbody className="divide-y divide-white/[0.06]">{COOKIES.map((c) => <tr key={c.name}><td className="px-4 py-3 align-top font-mono text-[13px] text-white">{c.name}</td><td className="px-4 py-3 align-top">{c.purpose}</td><td className="px-4 py-3 align-top whitespace-nowrap">{c.duration}</td></tr>)}</tbody>
            </table>
          </div>
        ) },
        { id: "properties", title: "How they are protected", body: <List items={[
          "All are first-party cookies set by Aitherly's own domain, marked HttpOnly (not readable by page scripts) and Secure (sent only over HTTPS) in deployed environments, with SameSite=Lax.",
          "Landing pages that customers publish with Aitherly are served without any cookies or scripts.",
        ]} /> },
        { id: "control", title: "Your control", body: <p>You can delete cookies in your browser settings at any time. Blocking the cookies above prevents signing in, because they are needed for the service to work.</p> },
      ]} />
  );
}
