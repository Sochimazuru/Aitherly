/**
 * Aitherly FAQ: the single source for the public FAQ page, in-app help and structured data.
 * Every answer describes implemented behaviour (plans, credits, exports, publishing, privacy).
 * When the product changes, change the answer here; nothing else duplicates this text.
 */
export interface FaqLink { href: string; label: string }
export interface FaqItem { id: string; q: string; a: string[]; links?: FaqLink[]; related?: string[] }
export interface FaqCategory { id: string; title: string; items: FaqItem[] }

export const FAQ: FaqCategory[] = [
  {
    id: "understanding", title: "Understanding Aitherly", items: [
      { id: "what-is-aitherly", q: "What exactly is Aitherly?", a: [
        "Aitherly is a workspace for founders that takes a business idea from first description to validated plan, product design and first customers. It has four connected modules: Founder Intelligence, Design Studio, AI Agents and Growth.",
        "Each idea lives in a venture. Everything you add to a venture (brief, assumptions, numbers, designs, drafts, landing page) is available to the AI tasks you run for it, so you do not repeat yourself across tools.",
      ], related: ["modules-difference", "who-for"] },
      { id: "who-for", q: "Who is Aitherly designed for?", a: [
        "First-time and early-stage founders, solo builders and small teams who want to test an idea before spending heavily on it. It also suits consultants and studios who evaluate several ideas at once.",
      ], related: ["no-experience", "multiple-ventures"] },
      { id: "problems", q: "What problems does it solve?", a: [
        "Early ideas usually live in scattered notes, spreadsheets, design files and waitlist tools, and it is hard to tell what has been proven from what is only believed. Aitherly keeps the whole venture in one place, so the research, the numbers, the designs and the next steps stay connected.",
      ], related: ["idea-to-business"] },
      { id: "idea-to-business", q: "How does Aitherly help someone turn an idea into a business?", a: [
        "You write a short brief, then work through validation (market analysis, competitor map, customer segments, a simulated buyer panel and unit economics), decide prices and strategy, design the product screens, publish a waitlist landing page and draft outreach to the people you want to talk to.",
        "Each step produces concrete output you can edit, and the Business Plan Advisor assembles it into a business plan you can download.",
      ], links: [{ href: "/how-it-works", label: "How it works" }], related: ["founder-intelligence", "create-venture"] },
      { id: "no-experience", q: "Is Aitherly suitable for someone with no business experience?", a: [
        "Yes. The onboarding asks a few plain questions about your idea, and every module explains what it is doing and why. Calculations such as contribution margin and break-even are done for you from the numbers you enter.",
        "Aitherly does not replace professional legal, tax or financial advice.",
      ], related: ["founder-intelligence"] },
      { id: "modules-difference", q: "What is the difference between Founder Intelligence, Design Studio, AI Agents and Growth?", a: [
        "Founder Intelligence validates the idea and its numbers: brief, assumptions, market and competitor analysis, customer segments, buyer panel, unit economics, advisory-board review, strategy and the business plan.",
        "Design Studio turns the venture into product screens for web or mobile that you can edit and export.",
        "AI Agents is a team of specialists (analyst, copywriter, planner) you can message in threads; they draft, plan and hand work to each other, and anything with outside effects waits for approval.",
        "Growth publishes waitlist landing pages, collects consented sign-ups and drafts outreach messages for you to send yourself.",
      ], related: ["what-is-aitherly"] },
      { id: "multiple-ventures", q: "Can I manage multiple business ideas and ventures?", a: [
        "Yes. A workspace can hold several ventures, each with its own brief, numbers, designs and pages. You can also belong to more than one workspace, for example a personal one and a team one, and switch between them.",
      ], links: [{ href: "/login?mode=signup", label: "Create an account" }], related: ["create-venture", "who-can-access"] },
    ],
  },
  {
    id: "ai", title: "AI capabilities", items: [
      { id: "how-ai-works", q: "How does Aitherly's AI work?", a: [
        "When you start an AI task, Aitherly sends the model the instructions for that task together with the relevant parts of your venture, and asks for a structured result. The result is checked against the expected format before it is saved, then shown to you labelled as AI generated.",
        "Long tasks run in the background with live progress, so you can keep working.",
      ], links: [{ href: "/legal/ai", label: "AI Use and Output" }], related: ["which-models", "ai-fails"] },
      { id: "which-models", q: "Which AI models power the platform?", a: [
        "Models from leading AI developers, accessed through OpenRouter. Quick tasks currently use Anthropic's Claude Haiku and analysis and design tasks Google's Gemini Flash-Lite, chosen by testing them on Aitherly's own tasks. The models can change as better ones become available.",
        "On the Builder and Studio plans you can add your own OpenRouter API key; tasks then run on your key, cost no Aitherly credits, and are billed by OpenRouter.",
      ], links: [{ href: "/pricing", label: "Plans" }], related: ["ai-private"] },
      { id: "founder-intelligence", q: "What can Founder Intelligence do?", a: [
        "It records your brief and assumptions, drafts a market analysis with demand signals to test and a sizing method, maps the competing alternatives, describes customer segments, runs a simulated buyer panel (including a Van Westendorp price range), calculates unit economics and break-even from your numbers, convenes an advisory board that reviews the venture through five lenses, drafts strategy sections and compiles the business plan.",
      ], related: ["research-markets", "plans-content"] },
      { id: "research-markets", q: "Can I use Aitherly to research competitors and markets?", a: [
        "When public web research is enabled, Idea Validator searches for market context and competitor alternatives using generalized customer-group and market/location terms, and Business Plan Advisor looks up official statistics and regulation for your market from government and institutional sources. No other specialist has internet access. It attaches source IDs, links and available publication dates, and the model must cite supplied sources for factual claims. If web research is not enabled or no relevant source is returned, the analyst keeps the findings as hypotheses and uses competitor archetypes instead of inventing company names or market statistics.",
        "Searches send only those generalized customer and market terms to Tavily, not your venture name, full brief, differentiation, assumptions or financial inputs. Tavily may use portions of query data to improve its service; search is separate from OpenRouter's zero-data-retention model routing. See the Privacy Policy and Tavily's privacy notice.",
        "Public sources are starting points, not proof of customer demand. Check the linked sources and validate demand with real buyers.",
      ], related: ["how-ai-works"] },
      { id: "plans-content", q: "Can AI generate business plans, strategies and marketing content?", a: [
        "Yes. Aitherly drafts strategy sections (value proposition, positioning, pricing, offer, business model, go to market, launch and operations), compiles a full business plan, writes landing-page copy and outreach drafts, and its copywriter agent drafts headlines, posts and emails on request.",
      ], related: ["edit-export"] },
      { id: "edit-export", q: "Can I edit, export or reuse AI-generated content?", a: [
        "Yes. You can edit any draft. The business plan downloads as a Markdown file, design screens export as HTML, PNG or an Aitherly design file, waitlist sign-ups export as CSV, and outreach drafts can be copied into your own email or messaging tool.",
        "You own the content you create and the results generated for you.",
      ], links: [{ href: "/legal/terms#content", label: "Terms: your content" }], related: ["who-owns"] },
      { id: "context", q: "Does Aitherly remember my venture context?", a: [
        "Yes. AI tasks read the venture's saved brief, assumptions, numbers and relevant earlier results, so the competitor map knows your customer and the strategy knows your price range. Agent conversations keep their thread history. Nothing from one workspace is used in another.",
      ], related: ["ai-private"] },
      { id: "ai-fails", q: "What happens when an AI request fails?", a: [
        "If the model provider fails, refuses the request or returns something that does not match the expected format, the run stops with a clear message and you are not charged for it. Credits reserved for it are released. You can retry the run from its page.",
      ], related: ["credits-changed", "ai-slow"] },
      { id: "ai-private", q: "Are my AI requests and generated content private?", a: [
        "Your workspace content is visible only to members of that workspace. When an AI task runs, the content it needs is sent through OpenRouter to the company hosting the model (today Google Vertex AI) to produce the result. Every request is limited to zero-data-retention endpoints and to providers that do not collect data for their own purposes. Aitherly does not use your content to train AI models.",
      ], links: [{ href: "/legal/privacy#ai", label: "Privacy Policy: AI processing" }], related: ["share-ai"] },
    ],
  },
  {
    id: "billing", title: "Plans, credits and billing", items: [
      { id: "free-vs-paid", q: "What is the difference between free and paid plans?", a: [
        "Starter is free and includes 150 credits a month, one published page, buyer panels of up to 20 personas and two design spaces. Builder ($24 a month) includes 600 credits, three published pages, panels of up to 50, ten design spaces, your own AI key and exports. Studio ($79 a month) includes 2,000 credits, ten published pages, panels of up to 100, fifty design spaces and team features.",
        "Current prices are always shown on the pricing page and before you pay.",
      ], links: [{ href: "/pricing", label: "Pricing" }], related: ["how-credits"] },
      { id: "how-credits", q: "How do credits work?", a: [
        "Credits pay for AI steps. When a run starts, Aitherly reserves the most it could cost; when it finishes, you are charged only for the steps it completed, and the rest is released. Calculations from your own numbers are free.",
      ], related: ["what-consumes", "credits-expire"] },
      { id: "what-consumes", q: "What consumes credits?", a: [
        "A fast model step costs 1 credit, a standard step 2 credits and a deep step 4 credits. Each simulated buyer in a panel costs 1 credit. Steps run on your own AI key cost no Aitherly credits. The pricing page lists the current costs.",
      ], links: [{ href: "/pricing", label: "Credit costs" }], related: ["usage-history"] },
      { id: "credits-expire", q: "Do unused credits expire?", a: [
        "Monthly plan credits expire at the end of each billing period and do not roll over. Top-up credits follow the expiry shown when you buy them: the 250-credit top-up expires after 90 days, the 1,000-credit top-up never expires. Aitherly spends credits that expire soonest first.",
      ], related: ["how-credits"] },
      { id: "upgrade-downgrade", q: "Can I upgrade or downgrade?", a: [
        "Yes. In Billing, choose another plan and complete checkout; the new plan's credits are added once the payment is confirmed. To move back to the free Starter plan, cancel your plan: it stays active until the end of the period you paid for, then the workspace moves to Starter.",
      ], related: ["cancel", "recurring"] },
      { id: "recurring", q: "How do recurring subscriptions work?", a: [
        "Paid plans renew automatically every month at the price shown, charged to the payment method you used, until you cancel. Each renewal adds that month's credits. Payments are processed by Paystack; card details never reach Aitherly.",
      ], related: ["payment-fails", "cancel"] },
      { id: "cancel", q: "How do I cancel?", a: [
        "Open Billing and choose Cancel plan next to your current plan. Renewal stops immediately; the plan stays active until the end of the period you paid for, then the workspace moves to Starter. Your content is kept.",
      ], links: [{ href: "/app/billing", label: "Open Billing" }], related: ["after-cancel"] },
      { id: "payment-fails", q: "What happens when my payment fails?", a: [
        "We notify you in Aitherly and you have 3 days to update your payment method. If the renewal still fails, the workspace moves to the free Starter plan. Nothing you created is deleted.",
      ], related: ["recurring"] },
      { id: "refund", q: "Can I request a refund?", a: [
        "Yes, in these cases: unused top-up credits within 14 days of purchase, any charge made in error or twice, and a fair share of a period in which the service was unavailable or seriously defective for a significant time. Subscription fees for the rest of a period after you cancel are not refunded, because the plan stays active until the period ends. Your statutory consumer rights are not affected.",
      ], links: [{ href: "/legal/terms#refunds", label: "Refund terms" }, { href: "/contact?topic=billing", label: "Ask for a refund" }], related: ["cancel"] },
      { id: "usage-history", q: "How can I view my usage and billing history?", a: [
        "Billing shows your available and held credits, daily usage, every grant, debit and expiry in a ledger that always adds up to your balance, and your plan and quotas. Each run's page shows what it reserved and what it charged.",
      ], links: [{ href: "/app/billing", label: "Open Billing" }], related: ["credits-changed"] },
    ],
  },
  {
    id: "projects", title: "Projects, design and publishing", items: [
      { id: "create-venture", q: "How do I create my first venture?", a: [
        "After you sign up, the onboarding asks for your workspace name and a few sentences about your idea, and creates your first venture from them. Later, open Projects in the sidebar and choose New venture.",
      ], links: [{ href: "/login?mode=signup", label: "Get started" }], related: ["create-project"] },
      { id: "create-project", q: "How do I create a project?", a: [
        "In Aitherly each project is a venture: one idea with its brief, numbers, research, designs and pages. Open Projects in the sidebar and choose New venture. Design spaces and landing pages are then created inside a venture.",
      ], related: ["design-studio"] },
      { id: "design-studio", q: "How does Design Studio work?", a: [
        "Create a design space for a venture, choose web or mobile and describe what you need. Aitherly plans the screens and draws each one from your venture's name, audience, problem and price. In the editor you can select any element, rewrite its text with AI or by hand, and keep versions. Screens export as HTML, PNG or an Aitherly design file.",
      ], related: ["landing-page", "who-owns"] },
      { id: "landing-page", q: "Can I create a landing page?", a: [
        "Yes. In Growth, create a landing page for a venture. Aitherly drafts the headline, subheadline and call to action from your brief, and you edit the rest. Visitors can join your waitlist with recorded consent.",
      ], related: ["publish"] },
      { id: "publish", q: "Can I publish my website?", a: [
        "Yes. Publishing a landing page puts it online on Aitherly's pages host after a person with permission approves it. The number of published pages depends on your plan. Published pages load without cookies or scripts.",
      ], related: ["custom-domain", "edit-published"] },
      { id: "custom-domain", q: "Can I connect my own domain?", a: [
        "Not yet. Published pages are served on Aitherly's pages host. Custom domains are not available at the moment.",
      ], related: ["publish"] },
      { id: "edit-published", q: "Can I edit an already published website?", a: [
        "Yes. Edit the page in Growth and publish again; republishing an already approved page updates it without using another page from your quota.",
      ], related: ["publish"] },
      { id: "who-owns", q: "Who owns my designs and generated content?", a: [
        "You do. You keep ownership of what you put into Aitherly and, as between you and us, of the results generated for you, to the extent the law allows. We only use your content to provide the service to you.",
      ], links: [{ href: "/legal/terms#content", label: "Terms: your content" }], related: ["edit-export"] },
      { id: "outreach", q: "Does Aitherly send emails or messages to my prospects?", a: [
        "No. Aitherly drafts outreach for the audience you choose, and you copy and send each message yourself from your own account. It never scrapes contact details and never sends messages on your behalf.",
      ], related: ["plans-content"] },
    ],
  },
  {
    id: "privacy", title: "Privacy, security and accounts", items: [
      { id: "protected", q: "How is my information protected?", a: [
        "Connections are encrypted, each workspace's data is separated in the database with row-level security, passwords are hashed with Argon2id, sign-in links and sessions are stored only as hashes, and AI keys you add are encrypted before they are stored. Sensitive account changes ask you to confirm it is you.",
      ], links: [{ href: "/legal/privacy#security", label: "Privacy Policy: security" }], related: ["who-can-access"] },
      { id: "who-can-access", q: "Who can access my workspace?", a: [
        "Only the members of that workspace, with the role the owner gives them: owner, admin, member or viewer. You invite people by email; they join by signing in with that address and accepting. Owners and admins can remove members and revoke invitations.",
      ], related: ["protected"] },
      { id: "share-ai", q: "Does Aitherly share my data with AI providers?", a: [
        "Only what an AI task needs, and only when you run one: that content is sent through OpenRouter to the model's host (today Google Vertex AI) to produce the result, under a zero-data-retention routing policy. We do not sell your data and do not use it to train AI models.",
      ], links: [{ href: "/legal/subprocessors", label: "Subprocessors" }], related: ["ai-private"] },
      { id: "delete-account", q: "Can I delete my account?", a: [
        "Yes. In Settings, Security, choose Delete account. You are signed out everywhere immediately and the account is locked. After 30 days we erase your sign-in details, delete workspaces where you are the only member, and anonymise your account. Content in workspaces shared with others stays with that workspace.",
      ], links: [{ href: "/legal/privacy#retention", label: "Retention" }], related: ["export-data"] },
      { id: "export-data", q: "Can I export my information?", a: [
        "You can download your business plan, export design screens and export waitlist sign-ups as CSV at any time. For a copy of all personal data we hold about you, send a privacy request and we will provide it within 30 days.",
      ], links: [{ href: "/contact?topic=privacy", label: "Send a privacy request" }], related: ["edit-export"] },
      { id: "reset-password", q: "How do I reset my password?", a: [
        "On the sign-in page choose Forgot password and enter your email. We send a link that works once and expires in 30 minutes; your other sessions are signed out when you set the new password.",
      ], links: [{ href: "/login?mode=forgot", label: "Reset password" }], related: ["oauth"] },
      { id: "oauth", q: "Can I sign in with Google or GitHub?", a: [
        "Yes, where they are enabled. You can connect Google and GitHub to an existing account in Settings, Security. Aitherly never joins two accounts just because they share an email address.",
      ], related: ["reset-password"] },
      { id: "after-cancel", q: "What happens to my information after subscription cancellation?", a: [
        "Nothing is deleted. Your workspace moves to the free Starter plan at the end of the paid period and all your content stays. Creating more than Starter allows (for example more published pages) needs a paid plan again. Data is deleted only when you delete your account or workspace.",
      ], related: ["delete-account", "cancel"] },
    ],
  },
  {
    id: "support", title: "Support and troubleshooting", items: [
      { id: "not-loading", q: "What should I do when a feature does not load?", a: [
        "Refresh the page first, then check your connection. If it keeps failing, send us a support message with the page address and what you clicked; that lets us find the problem quickly.",
      ], links: [{ href: "/contact?topic=support", label: "Contact support" }], related: ["report-problem"] },
      { id: "ai-slow", q: "What happens when AI generation takes too long?", a: [
        "Runs continue in the background and show live progress, so you can leave the page and come back. A run that exceeds its time limit stops and is charged only for completed steps. You can cancel a running task from its page.",
      ], related: ["ai-fails"] },
      { id: "credits-changed", q: "Why did my credits change?", a: [
        "The ledger in Billing lists every change: monthly grants, top-ups, credits reserved by running tasks, charges for completed steps, releases of unused reservations and expiries. Held credits return to your balance when a run ends.",
      ], links: [{ href: "/app/billing", label: "Open Billing" }], related: ["usage-history"] },
      { id: "report-problem", q: "How do I report a problem?", a: [
        "Use the contact form and choose Support. Include what you expected, what happened and, for a run, the link to its page.",
      ], links: [{ href: "/contact?topic=support", label: "Report a problem" }], related: ["contact-support"] },
      { id: "contact-support", q: "How do I contact support?", a: [
        "Through the contact form: choose Support, Billing or Privacy so your message reaches the right person. We reply to the email address you give.",
      ], links: [{ href: "/contact", label: "Contact" }], related: ["feature-request"] },
      { id: "feature-request", q: "How do I submit a feature request?", a: [
        "Send it through the contact form with the topic General question. Tell us what you are trying to do; the problem matters more to us than a specific solution.",
      ], links: [{ href: "/contact?topic=general", label: "Suggest a feature" }] },
      { id: "replay-tour", q: "How do I see the product tour again?", a: [
        "Open Help in the sidebar and choose Replay product tour, or use the same option in Settings.",
      ] },
    ],
  },
];

export const FAQ_INDEX = new Map(FAQ.flatMap((c) => c.items.map((i) => [i.id, { ...i, category: c.id }] as const)));

/** The FAQ page's topic order: the same questions, grouped the way founders look for answers. */
const PAGE_GROUPS: [id: string, title: string, ids: string[]][] = [
  ["getting-started", "Getting started", ["what-is-aitherly", "who-for", "problems", "idea-to-business", "no-experience", "modules-difference", "multiple-ventures", "create-venture", "create-project", "replay-tour"]],
  ["founder-intelligence", "Founder Intelligence", ["founder-intelligence", "research-markets", "plans-content", "context"]],
  ["design-studio", "Design Studio", ["design-studio", "landing-page", "publish", "custom-domain", "edit-published", "who-owns", "edit-export"]],
  ["ai-agents", "AI Agents", ["how-ai-works", "which-models", "ai-fails", "ai-slow", "outreach", "ai-private", "share-ai"]],
  ["credits", "Credits and usage", ["how-credits", "what-consumes", "credits-expire", "credits-changed", "usage-history"]],
  ["payments", "Payments and subscriptions", ["free-vs-paid", "upgrade-downgrade", "recurring", "cancel", "payment-fails", "refund", "after-cancel"]],
  ["account", "Account management", ["protected", "who-can-access", "delete-account", "export-data", "reset-password", "oauth", "not-loading", "report-problem", "contact-support", "feature-request"]],
];
export function faqPageGroups(): FaqCategory[] {
  const byId = new Map(FAQ.flatMap((c) => c.items.map((i) => [i.id, i] as const)));
  const used = new Set<string>();
  const groups = PAGE_GROUPS.map(([id, title, ids]) => ({ id, title, items: ids.map((x) => { used.add(x); return byId.get(x); }).filter((x): x is FaqItem => !!x) }));
  // Anything added to FAQ later but not yet filed above still appears, under its original topic.
  const rest = FAQ.flatMap((c) => c.items.filter((i) => !used.has(i.id)));
  if (rest.length) groups.push({ id: "more", title: "More questions", items: rest });
  return groups;
}
