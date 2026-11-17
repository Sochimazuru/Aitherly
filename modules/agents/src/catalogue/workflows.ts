/**
 * Workflow presets: staged teams of specialists and existing Aitherly agents. A preset never runs the
 * whole catalogue: each stage lists a small team, some steps on by default and some optional, and the
 * user can switch steps off, add specialists and see the credit estimate before anything starts.
 * Adapted from the agency-agents NEXUS phases (discovery → strategy → build → quality gate) for a
 * founder's first customer.
 */
import { getSpecialist, specialistCredits } from "./index";

export type Step =
  | { kind: "specialist"; id: string; optional?: boolean; task: string }
  /** An existing Aitherly agent that saves its real result in its module (validation, numbers, screens, drafts). */
  | { kind: "agent"; agentKey: string; title: string; input: "project" | "strategy" | "panel" | "outreach" | "design" | "text"; optional?: boolean; credits: number; task: string; needsProject: true };

export interface Stage { id: string; title: string; goal: string; deliverables: string[]; steps: Step[]; gate?: boolean }
export interface Preset { id: string; name: string; summary: string; recommendedFor: string; stages: Stage[]; recommended?: boolean }

const s = (id: string, task: string, optional = false): Step => ({ kind: "specialist", id, task, optional });
const a = (agentKey: string, title: string, input: Extract<Step, { kind: "agent" }>["input"], credits: number, task: string, optional = false): Step =>
  ({ kind: "agent", agentKey, title, input, credits, task, optional, needsProject: true });

const QUALITY: Stage = {
  id: "quality", title: "Quality and execution", goal: "Check the work honestly and turn it into a prioritised plan", gate: true,
  deliverables: ["Quality review", "Outstanding issues", "Prioritised tasks on the team board", "Next actions"],
  steps: [
    s("launch_reality_checker", "Review every deliverable for unsupported claims, gaps and risks; give a PASS or NEEDS WORK verdict with the single most important fix."),
    s("project_planner", "Turn the findings into a prioritised execution roadmap and this week's tasks."),
    s("accessibility_specialist", "Check the proposed pages and messages for accessibility and clarity issues.", true),
    s("product_quality_reviewer", "Assess overall product quality and list the issues to fix before launch.", true),
  ],
};

export const PRESETS: Preset[] = [
  {
    id: "first_customer_launch", name: "First Customer Launch", recommended: true,
    summary: "From a validated problem to a priced offer, a landing page and an outreach plan for your first paying customer.",
    recommendedFor: "A newly created venture",
    stages: [
      { id: "validation", title: "Idea and problem validation", goal: "Know whether the problem is real and worth solving",
        deliverables: ["Problem assessment", "Market evidence (sourced or labelled as hypothesis)", "Competitor map", "Risks", "Opportunity assessment"],
        steps: [
          a("founder.validation", "Idea Validator", "project", 8, "Market analysis, competitor map, segments, risks and an opportunity score saved to Founder Intelligence."),
          s("business_feasibility_specialist", "Judge feasibility: the riskiest assumption, kill criteria and the cheapest test that would change the decision."),
          s("market_research_specialist", "Summarise demand signals and trends, separating evidence from hypotheses.", true),
          s("industry_research_specialist", "Map how the industry works: buyers, budgets, regulation and timing.", true),
        ] },
      { id: "discovery", title: "Customer discovery", goal: "Find reachable early adopters and learn their real pains",
        deliverables: ["Reachable customer segments", "Pain points", "Interview questions", "Discovery plan", "Early adopter profiles", "Validation experiments"],
        steps: [
          s("market_segmentation_specialist", "Rank reachable segments and choose the first one to approach."),
          s("customer_interview_coach", "Write a customer interview guide and a plan to run ten interviews this week."),
          s("customer_persona_architect", "Describe two early-adopter profiles and how to find them.", true),
          s("ux_research_specialist", "Design validation experiments that produce evidence of demand.", true),
        ] },
      { id: "offer", title: "Offer and pricing", goal: "Shape an offer the first customer can say yes to",
        deliverables: ["Value proposition", "Initial offer", "Suggested pricing", "Unit economics", "Pricing tests"],
        steps: [
          s("offer_development_specialist", "Shape the initial offer: what is included, the guarantee and the call to action."),
          s("pricing_strategist", "Recommend a launch price and two pricing tests, using the saved numbers where they exist."),
          a("agents.analyst", "Financial Analyst", "text", 2, "Explain unit economics and break-even from the saved numbers (deterministic calculators)."),
          a("founder.strategy", "Business Strategist", "strategy", 6, "Draft value proposition, positioning, pricing and offer sections saved to Founder Intelligence.", true),
        ] },
      { id: "brand", title: "Brand and product presentation", goal: "Present the product clearly with one conversion goal",
        deliverables: ["Brand direction", "Design direction", "Landing page structure", "Product screens", "Conversion objective"],
        steps: [
          s("brand_strategist", "Define brand personality, voice and the core message."),
          s("landing_page_conversion_specialist", "Structure the landing page around one conversion goal with honest proof."),
          s("visual_identity_specialist", "Describe the visual direction: mood, colour roles and imagery.", true),
          a("design.screen_generator", "Product Designer", "design", 22, "Draw a landing page and a sign-up screen in a new design space, reviewed and refined.", true),
        ] },
      { id: "acquisition", title: "Customer acquisition", goal: "Reach and convert the first customers",
        deliverables: ["First-customer acquisition plan", "Outreach messages", "Channels", "Lead list structure", "Follow-up sequence", "Measurable goals"],
        steps: [
          s("growth_strategist", "Choose two acquisition channels for the first ten customers with weekly targets."),
          s("lead_generation_specialist", "Define the lead list structure (fields, sources) and a follow-up sequence."),
          a("growth.outreach_writer", "Sales Outreach Specialist", "outreach", 2, "Draft three outreach messages saved to Growth (never sent automatically)."),
          s("copywriting_specialist", "Write landing page headline and call-to-action options to test.", true),
          s("seo_specialist", "List the search terms and pages worth creating first.", true),
          s("content_strategist", "Plan four weeks of content that supports outreach.", true),
        ] },
      QUALITY,
    ],
  },
  { id: "market_research", name: "Market Research", summary: "Demand, competitors, segments and evidence quality.", recommendedFor: "Before committing to an idea",
    stages: [
      { id: "research", title: "Research", goal: "Understand the market", deliverables: ["Market analysis", "Competitor map", "Segments"], steps: [
        a("founder.validation", "Idea Validator", "project", 8, "Market analysis and competitor map saved to Founder Intelligence."),
        s("competitor_intelligence_specialist", "Map alternatives and their weaknesses."), s("market_segmentation_specialist", "Rank segments."),
        s("industry_research_specialist", "Explain industry structure.", true), s("evidence_statistics_specialist", "Judge the strength of the evidence.", true)] },
      { id: "synthesis", title: "Synthesis", goal: "Decide what the research means", gate: true, deliverables: ["Executive summary", "Open questions"], steps: [
        s("executive_summary_writer", "Summarise findings in one page with the decision they point to."), s("launch_reality_checker", "Challenge the conclusions.", true)] },
    ] },
  { id: "product_development", name: "Product Development", summary: "Discovery, UX architecture, scope and a build plan.", recommendedFor: "Turning a validated idea into a first version",
    stages: [
      { id: "discovery", title: "Product discovery", goal: "Decide what to build first", deliverables: ["Problem framing", "MVP scope", "Success metrics"], steps: [
        s("product_discovery_architect", "Frame the problem, the first users and the smallest useful version."), s("ux_research_specialist", "Plan what to learn from users first."),
        s("validation_experiment_tracker", "Define the experiments and their success thresholds.", true)] },
      { id: "design", title: "UX and interface", goal: "Shape the experience", deliverables: ["UX architecture", "Interface direction", "Screens"], steps: [
        s("ux_architecture_specialist", "Map navigation, user journeys and key screens."), s("interface_design_specialist", "Describe the interface patterns and states."),
        a("design.screen_generator", "Product Designer", "design", 22, "Draw and review the key screens in a new design space.", true)] },
      { id: "build", title: "Build plan", goal: "Plan delivery", deliverables: ["Architecture outline", "Prioritised backlog"], steps: [
        s("software_architect", "Outline a simple architecture for the first version."), s("sprint_prioritisation_specialist", "Prioritise the backlog into the first two sprints.")] },
      QUALITY,
    ] },
  { id: "website_launch", name: "Website Launch", summary: "Brand, page structure, screens, copy and a launch checklist.", recommendedFor: "Launching a site or landing page",
    stages: [
      { id: "direction", title: "Direction", goal: "Agree what the site must do", deliverables: ["Brand direction", "Conversion objective", "Page structure"], steps: [
        s("brand_strategist", "Brand personality and core message."), s("landing_page_conversion_specialist", "Page structure around one conversion goal."),
        s("design_system_architect", "Token roles and component rules for the site.", true)] },
      { id: "build", title: "Screens and copy", goal: "Produce the pages", deliverables: ["Screens", "Copy options", "SEO basics"], steps: [
        a("design.screen_generator", "Product Designer", "design", 22, "Draw, review and refine the site screens."), s("copywriting_specialist", "Headline and call-to-action options."),
        s("seo_specialist", "Titles, descriptions and the first pages to rank.", true), s("responsive_design_specialist", "Responsive behaviour per section.", true)] },
      { id: "quality", title: "Launch check", goal: "Ship it with confidence", gate: true, deliverables: ["Accessibility review", "Launch checklist"], steps: [
        s("accessibility_specialist", "Accessibility review of the planned pages."), s("visual_quality_reviewer", "Visual quality review against the brand."), s("project_planner", "Launch checklist and tasks.")] },
    ] },
  { id: "marketing_campaign", name: "Marketing Campaign", summary: "Positioning, channels, content calendar and measurement.", recommendedFor: "A focused campaign",
    stages: [
      { id: "plan", title: "Campaign plan", goal: "Decide message and channels", deliverables: ["Campaign brief", "Channels", "Budget split"], steps: [
        s("growth_strategist", "Campaign goal, audience and channels."), s("content_strategist", "Message pillars and a content calendar."),
        s("social_media_strategist", "Social plan per platform.", true), s("ad_creative_strategist", "Ad concepts if paid media is used.", true)] },
      { id: "assets", title: "Assets", goal: "Write the pieces", deliverables: ["Copy", "Email sequence"], steps: [
        s("copywriting_specialist", "Copy for each channel."), s("email_marketing_strategist", "A short email sequence.", true)] },
      { id: "measure", title: "Measurement", goal: "Know what worked", gate: true, deliverables: ["Tracking plan", "Review"], steps: [
        s("marketing_measurement_specialist", "What to track and how."), s("launch_reality_checker", "Challenge claims and assumptions.", true)] },
    ] },
  { id: "sales_outreach", name: "Sales and Outreach", summary: "ICP, lead list, outreach drafts, follow-ups and pipeline.", recommendedFor: "Selling to the first accounts",
    stages: [
      { id: "target", title: "Targeting", goal: "Know who to contact", deliverables: ["Ideal customer profile", "Lead list structure"], steps: [
        s("lead_generation_specialist", "Ideal customer profile and lead list structure."), s("market_segmentation_specialist", "Which segment to start with.", true)] },
      { id: "outreach", title: "Outreach", goal: "Start conversations", deliverables: ["Outreach drafts", "Follow-up sequence", "Discovery call guide"], steps: [
        a("growth.outreach_writer", "Sales Outreach Specialist", "outreach", 2, "Outreach drafts saved to Growth (you send them yourself)."), s("customer_interview_coach", "Discovery call guide."),
        s("deal_strategist", "How to qualify and close the first deals.", true), s("proposal_writer", "A one-page proposal template.", true)] },
      { id: "pipeline", title: "Pipeline", goal: "Keep momentum", gate: true, deliverables: ["Pipeline stages", "Weekly targets", "Tasks"], steps: [
        s("sales_pipeline_analyst", "Pipeline stages and weekly targets."), s("project_planner", "This week's sales tasks.")] },
    ] },
  { id: "business_plan", name: "Business Plan Development", summary: "Strategy, model, financials and a compiled plan.", recommendedFor: "Preparing a plan for partners or funding",
    stages: [
      { id: "strategy", title: "Strategy", goal: "Set direction", deliverables: ["Strategy sections", "Business model"], steps: [
        a("founder.strategy", "Business Strategist", "strategy", 6, "Strategy sections saved to Founder Intelligence."), s("business_model_specialist", "Business model and revenue logic.")] },
      { id: "finance", title: "Financials", goal: "Make the numbers credible", deliverables: ["Unit economics", "Financial plan"], steps: [
        a("agents.analyst", "Financial Analyst", "text", 2, "Unit economics from saved numbers."), s("financial_planning_analyst", "12-month financial plan assumptions.", true)] },
      { id: "plan", title: "Plan", goal: "Compile and challenge", gate: true, deliverables: ["Business plan", "Red-team critique"], steps: [
        a("founder.plan_compiler", "Business Plan Advisor", "project", 4, "Compile the versioned business plan with a computed verdict."), s("plan_red_team_critic", "Red-team the plan and list what would sink it.")] },
    ] },
  { id: "financial_planning", name: "Financial Planning", summary: "Unit economics, pricing, forecasts and tracking.", recommendedFor: "Getting the numbers right",
    stages: [
      { id: "numbers", title: "Numbers", goal: "Understand the economics", deliverables: ["Unit economics", "Pricing"], steps: [
        a("agents.analyst", "Financial Analyst", "text", 2, "Unit economics from saved numbers."), s("pricing_strategist", "Pricing recommendation.")] },
      { id: "plan", title: "Plan", goal: "Plan the year", gate: true, deliverables: ["Forecast assumptions", "Tracking", "Tax notes"], steps: [
        s("financial_planning_analyst", "Forecast assumptions and scenarios."), s("finance_tracking_specialist", "What to track monthly.", true),
        s("tax_planning_specialist", "Tax questions to raise with an adviser.", true), s("bookkeeping_controller", "Bookkeeping setup.", true)] },
    ] },
  { id: "product_improvement", name: "Product Improvement", summary: "Feedback, analytics, experiments and priorities.", recommendedFor: "Improving a live product",
    stages: [
      { id: "learn", title: "Learn", goal: "Find what to improve", deliverables: ["Insights", "Metrics review"], steps: [
        s("customer_discovery_specialist", "Synthesise customer feedback into priorities."), s("product_analytics_reporter", "Which metrics show the problem.", true),
        s("behavioural_design_specialist", "Behavioural fixes for drop-off points.", true)] },
      { id: "decide", title: "Decide", goal: "Pick and test", gate: true, deliverables: ["Experiments", "Backlog"], steps: [
        s("validation_experiment_tracker", "Experiments with success thresholds."), s("sprint_prioritisation_specialist", "Prioritised backlog.")] },
    ] },
  { id: "technical_development", name: "Technical Development", summary: "Architecture, backend, security and testing plans.", recommendedFor: "Planning a technical build",
    stages: [
      { id: "architecture", title: "Architecture", goal: "Design the system", deliverables: ["Architecture", "Data model"], steps: [
        s("software_architect", "System architecture and trade-offs."), s("backend_architect", "APIs and data model.", true), s("frontend_implementation_specialist", "Frontend structure.", true)] },
      { id: "quality", title: "Security and testing", goal: "Build it safely", gate: true, deliverables: ["Security review", "Test plan"], steps: [
        s("application_security_engineer", "Threats and controls."), s("test_automation_engineer", "Test strategy."), s("code_reviewer", "Review checklist.", true)] },
    ] },
  { id: "customer_support", name: "Customer Support", summary: "Support playbook, responses, success and compliance.", recommendedFor: "Setting up support",
    stages: [
      { id: "setup", title: "Support setup", goal: "Help customers well", deliverables: ["Support playbook", "Response templates"], steps: [
        s("customer_service_specialist", "Support playbook and service levels."), s("support_response_specialist", "Response templates for common questions.")] },
      { id: "retain", title: "Retention", goal: "Keep customers", gate: true, deliverables: ["Onboarding plan", "Compliance notes"], steps: [
        s("customer_success_specialist", "Onboarding and retention plan."), s("data_privacy_advisor", "Privacy points for support data.", true)] },
    ] },
];

export const getPreset = (id: string) => PRESETS.find((p) => p.id === id);
export const stepKey = (st: Step) => (st.kind === "specialist" ? `s:${st.id}` : `a:${st.agentKey}`);
export const stepCredits = (st: Step) => (st.kind === "specialist" ? specialistCredits(getSpecialist(st.id)!) : st.credits);
export const stepTitle = (st: Step) => (st.kind === "specialist" ? getSpecialist(st.id)!.name : st.title);

/** Overhead per workflow: the final synthesis (fast) plus one bounded revision after a NEEDS WORK gate. */
export const SYNTHESIS_CREDITS = 1;
export const REVISION_ALLOWANCE = 2;

export interface PlanOptions { disabled?: string[]; enabled?: string[]; added?: { stageId: string; id: string }[]; hasProject: boolean }
export interface PlannedStep { key: string; kind: Step["kind"]; title: string; task: string; credits: number; optional: boolean; active: boolean; reason?: string; ref: string }
export interface WorkflowPlan { presetId: string; name: string; stages: { id: string; title: string; goal: string; gate: boolean; deliverables: string[]; steps: PlannedStep[] }[]; credits: { steps: number; overhead: number; total: number }; activeSteps: number }

/**
 * The execution plan the user sees and the run follows. Default steps are on, optional steps are off
 * unless enabled; agent steps that need a venture are skipped without one. Estimate = sum of active
 * step budgets + synthesis + one bounded revision if a quality gate is active.
 */
export function planWorkflow(presetId: string, o: PlanOptions): WorkflowPlan {
  const p = getPreset(presetId);
  if (!p) throw new Error(`Unknown workflow ${presetId}`);
  const disabled = new Set(o.disabled ?? []), enabled = new Set(o.enabled ?? []);
  const stages = p.stages.map((st) => {
    const extra: Step[] = (o.added ?? []).filter((x) => x.stageId === st.id && getSpecialist(x.id)).map((x) => s(x.id, `Contribute your specialism to: ${st.goal.toLowerCase()}.`));
    const steps = [...st.steps, ...extra].map((step) => {
      const key = stepKey(step);
      let active = step.optional ? enabled.has(key) || extra.includes(step) : !disabled.has(key);
      if (extra.includes(step) && disabled.has(key)) active = false;
      let reason: string | undefined;
      if (active && step.kind === "agent" && !o.hasProject) { active = false; reason = "Needs a venture"; }
      return { key, kind: step.kind, title: stepTitle(step), task: step.task, credits: stepCredits(step), optional: !!step.optional, active, reason, ref: step.kind === "specialist" ? step.id : step.agentKey };
    });
    return { id: st.id, title: st.title, goal: st.goal, gate: !!st.gate, deliverables: st.deliverables, steps };
  });
  const active = stages.flatMap((x) => x.steps).filter((x) => x.active);
  const gate = stages.some((x) => x.gate && x.steps.some((y) => y.active));
  const stepsCredits = active.reduce((sum, x) => sum + x.credits, 0);
  const overhead = active.length ? SYNTHESIS_CREDITS + (gate ? REVISION_ALLOWANCE : 0) : 0;
  return { presetId, name: p.name, stages, credits: { steps: stepsCredits, overhead, total: stepsCredits + overhead }, activeSteps: active.length };
}
