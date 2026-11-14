import type { Metadata } from "next";
import { ContactLine, LegalPage, List } from "@/components/site/legal";
import { COMPANY, contacts, EFFECTIVE, LEGAL_VERSIONS } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Legal Notice", description: "Who operates Aitherly: CLASSY-TEK LTD, registered in Nigeria." };
export const dynamic = "force-dynamic";

export default function NoticePage() {
  const c = contacts();
  return (
    <LegalPage eyebrow="Legal" title="Legal Notice" updated={EFFECTIVE} version={LEGAL_VERSIONS.terms}
      sections={[
        { id: "operator", title: "Operator", body: <List items={[
          <>Aitherly is a product and brand of <strong className="font-medium text-white">{COMPANY.name}</strong>.</>,
          <>Company: {COMPANY.identity}.</>,
          <>Website: theaitherly.com.</>,
        ]} /> },
        { id: "contact", title: "Contact", body: <p>Support: <ContactLine email={c.support} topic="support" />. Privacy: <ContactLine email={c.privacy} topic="privacy" />.</p> },
        { id: "content", title: "Content", body: <p>Landing pages published with Aitherly are created by our customers, who are responsible for them. To report a page that you believe is unlawful, <ContactLine email={c.support} topic="support" /> with its address.</p> },
      ]} />
  );
}
