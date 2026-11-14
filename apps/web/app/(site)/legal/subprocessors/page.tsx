import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal";
import { COMPANY, EFFECTIVE, LEGAL_VERSIONS, processors } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Subprocessors", description: "The service providers that process personal data for Aitherly, their purpose, location and status." };
export const dynamic = "force-dynamic";

export default function SubprocessorsPage() {
  const subs = processors();
  return (
    <LegalPage eyebrow="Legal" title="Subprocessors" updated={EFFECTIVE} version={LEGAL_VERSIONS.dpa}
      sections={[
        { id: "list", title: "Current list", body: <>
          <p>{COMPANY.name} uses these service providers to run Aitherly. Each processes personal data only to provide its service to us, under data-protection terms. “Active” means the provider is in use in this environment; “Not yet active” means the integration exists but is not switched on, and no personal data is sent to it.</p>
          <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-white/[0.03] text-[12px] uppercase tracking-[0.08em] text-faint"><tr><th scope="col" className="px-4 py-3 font-medium">Provider</th><th scope="col" className="px-4 py-3 font-medium">Purpose</th><th scope="col" className="px-4 py-3 font-medium">Personal data</th><th scope="col" className="px-4 py-3 font-medium">Location</th><th scope="col" className="px-4 py-3 font-medium">Status</th></tr></thead>
              <tbody className="divide-y divide-white/[0.06]">
                {subs.map((s) => <tr key={s.name} data-testid={`sub-${s.name.toLowerCase().replace(/\s+/g, "-")}`}><td className="px-4 py-3 align-top text-white">{s.name}</td><td className="px-4 py-3 align-top">{s.purpose}</td><td className="px-4 py-3 align-top">{s.data}</td><td className="px-4 py-3 align-top">{s.location}</td><td className="px-4 py-3 align-top whitespace-nowrap">{s.active ? "Active" : "Not yet active"}{s.note ? <span className="block text-[12px] text-faint">{s.note}</span> : null}</td></tr>)}
              </tbody>
            </table>
          </div>
        </> },
        { id: "changes", title: "Changes", body: <p>We update this page at least 30 days before adding or replacing a provider that processes customer personal data, as described in the Data Processing Addendum.</p> },
      ]} />
  );
}
