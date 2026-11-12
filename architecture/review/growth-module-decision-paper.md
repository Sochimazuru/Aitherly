# Decision paper: Aitherly Growth

Phase 3.1, 2026-11-11.

* **Question:** does the proposed Growth module (lead discovery, demo-site generation, public hosting, outreach) belong in Aitherly's initial product scope?
* **Status:** this paper is a recommendation **for the platform owner's decision**. Nothing here approves third-party lead collection or outreach.
* **Legal caveat:** the legal points below are risk flags for counsel, not legal advice.

## 1. Contribution to the idea-to-first-customer journey

```text
Validate (Founder Intelligence) → Design (Aitherly Design) → First customers (?)
```

* **What Growth contributes:** it closes the last step of that journey.
* **Who it actually serves, per the source product evidence:** agencies and freelancers selling websites **to local businesses** (research Report 2, `prospo/05`). That is one specific go-to-market motion.
* **Who it does not serve:** a founder whose customers are consumers or other SaaS teams, which is the typical user of the validate-and-design modules.
* **Where it overlaps:** Founder Intelligence already produces the target customer and the offer. The genuinely general need is "reach first customers", which can be partly met without collecting third-party data.

## 2. Capability assessment

| Capability | Value | Complexity | Risk | Evidence level |
|---|---|---|---|---|
| **Lead discovery** (local businesses from places data) | High for the agency segment, low for others | Medium: vendor integration, deduplication, enrichment | **High.** The current source is UNKNOWN (G-PR-7, Risk #4). Places-data terms commonly restrict scraping, bulk storage and reuse, so the licence must be verified before design. | UNKNOWN |
| **Demo-site generation** | High: the source's distinctive "wow" moment | Low–Medium: reuses the Design generation pipeline and `infra/render` | Low–Medium. It uses third-party business names and details in a site the business never asked for, which raises misrepresentation and trademark questions. | CONFIRMED (hosted sites exist) |
| **Public hosting** (site-host, custom domains, forms, analytics) | High: needed by Design shares and founder landing pages too | Medium | Medium: abuse (phishing) and visitor-privacy notice. Mitigated by ADR-013. | CONFIRMED pattern |
| **Outreach** (WhatsApp, email drafts and sending) | High conversion value | Medium | **High.** Business-initiated WhatsApp messages generally require prior opt-in under WhatsApp's business policies. Unsolicited marketing email or SMS to sole traders falls under ePrivacy/PECR rules in the UK and EU (often consent-based for individuals). Platform bans and regulatory complaints are realistic. | O (feature list) |

## 3. Data licensing, privacy and retention

* **Personal data:** Growth would make Aitherly a processor, and possibly a **controller**, of third-party personal data. Sole traders' names, phone numbers and emails are personal data.
* **Obligations this triggers:**
  * a lawful basis per purpose (a legitimate-interest assessment at minimum), and a DPIA if the processing is large-scale;
  * Article 14 information to data subjects when data is not collected from them;
  * retention limits, erasure on request, and a cross-workspace suppression list (opt-outs must survive a different agency re-collecting the same business);
  * sub-processor disclosures (places-data vendor, messaging provider).
* **Visitor tracking:** tracking on hosted sites needs a notice, or a cookieless aggregate design (inherited Risk #5).
* **Current evidence:** the source product's privacy terms lack a lawful basis, retention and sub-processor list (research Risk #3, CONFIRMED). Nothing reusable exists on the compliance side.

## 4. Legal and operational complexity

| Area | Load |
|---|---|
| Legal | A licensed data contract, LIA/DPIA, privacy-notice rewrite, and channel-policy compliance (WhatsApp Business, email deliverability rules, anti-spam laws per country) |
| Operations | Abuse handling (spam, phishing sites), takedown process, deliverability monitoring, suppression-list maintenance, support for data-subject requests |
| Engineering | About 30% of the platform's total schema and integration surface, for one customer segment |
| Business | It splits the product's positioning between a founder workspace and an agency lead machine, with a different buyer, pricing (quotas) and support load |

## 5. Options

| Option | Description | Pros | Cons |
|---|---|---|---|
| **A. Growth in the MVP** | Build leads, sites, outreach and hosting in release 1 | Feature parity with the source; a complete journey for agencies | Highest legal and operational risk; blocked on unknown evidence (data source, executor, tools); delays the MVP |
| **B. Defer Growth; ship a consent-safe "Launch" slice in the MVP** | MVP includes: publish a **landing page and waitlist** from Design (site-host, first-party opt-in sign-ups), plus **outreach drafts the founder sends personally** to contacts they already have. **No third-party data collection, and no platform sending.** | Covers "first customers" for the core founder audience; reuses site-host and Design; minimal personal-data exposure (first-party, opt-in only) | Agencies lose the lead machine until a later release |
| C. Drop Growth entirely | Never build lead discovery or outreach | Simplest | Discards the source product's main asset and its existing paying users |

## 6. Recommendation

**Option B: Growth is not in the initial product scope.**

**What goes into the MVP instead:**

* Ship the **consent-safe Launch slice**: a landing page, a waitlist capturing first-party opt-in sign-ups, and outreach drafts the user sends themselves.
* Place it inside Design and Infrastructure. It is not a separate module.

**What happens to Growth:** it becomes a **candidate for a later release**. It may be scheduled only once all of the following gates are met:

1. Owner access confirms the current lead-data source and executor (research `shared/11`, P3, P5).
2. A licensed places-data vendor contract permits the intended storage and use.
3. Counsel signs off on the LIA/DPIA, the Article 14 notices and the per-channel policy for each target country.
4. Outreach is **draft-only, or opt-in-only** for platform-sent messages, with a cross-workspace suppression list and approval on every send.
5. An abuse and takedown process exists for site-host.
6. A decision is made on whether existing source-product users are migrated or kept on the source product until then.

**Architectural consequence:** nothing in Core or Infrastructure changes.

* Keep the `growth` schema **reserved** but empty.
* Keep the tool-permission categories `external_message` and `spend` in the run engine, because Design and Founder may need them later.
* Keep site-host, custom domains and `infra.form_submission`; the Launch slice uses them.

**Decision required from the platform owner:** accept Option B, choose A, or choose C. Separately, decide what happens to the source product's existing customers in the meantime.
