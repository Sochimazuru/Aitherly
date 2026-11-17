#!/usr/bin/env python3
"""
Builds modules/agents/src/catalogue/specialists.generated.json from an inventory of the upstream
msitarzewski/agency-agents repository (MIT). Run from the repository root:

  python3 -I scripts/catalogue/build-specialist-catalogue.py <inventory.json> <upstream-commit>

The inventory is produced by parsing every agent file's front matter and its Core Mission, Critical
Rules, Workflow and Success Metrics sections. Every upstream agent becomes exactly one Aitherly
specialist (Aitherly-native id and name, category, relevance, model tier, adapted instructions,
attribution). A few Aitherly-native roles the upstream set lacks are added with their sources.
"""
import json, re, sys

inv = json.load(open(sys.argv[1]))
COMMIT = sys.argv[2]

CATEGORY = {
    "research": "Research and validation", "customers": "Customers and UX research", "design": "Design and brand",
    "marketing": "Marketing and content", "sales": "Sales and acquisition", "finance": "Finance and business model",
    "strategy": "Strategy and operations", "product": "Product and delivery", "quality": "Quality and review",
    "engineering": "Engineering", "security": "Security, privacy and compliance", "industry": "Industry and regional",
    "immersive": "Games and immersive", "geo": "Geospatial",
}
DIVISION_CATEGORY = {
    "academic": "research", "design": "design", "engineering": "engineering", "finance": "finance", "game-development": "immersive",
    "gis": "geo", "healthcare": "industry", "marketing": "marketing", "paid-media": "marketing", "product": "product",
    "project-management": "strategy", "research": "research", "sales": "sales", "security": "security",
    "spatial-computing": "immersive", "specialized": "industry", "support": "customers", "testing": "quality",
}
DIVISION_RELEVANCE = {"engineering": "technical", "game-development": "niche", "gis": "niche", "spatial-computing": "niche", "security": "technical", "academic": "supporting", "healthcare": "niche"}

# upstream name -> (aitherly name, category key, relevance, tier, existing aitherly agent or None)
O = {
    # Design: the 14 design-pipeline roles (natives added below for those without a direct upstream match)
    "Product Manager": ("Product Discovery Architect", "product", "core", "standard", None),
    "UX Researcher": ("UX Research Specialist", "customers", "core", "standard", None),
    "UX Architect": ("UX Architecture Specialist", "design", "core", "standard", None),
    "UI Designer": ("Interface Design Specialist", "design", "core", "standard", "design.screen_generator"),
    "Visual Storyteller": ("Visual Identity Specialist", "design", "core", "standard", None),
    "Brand Guardian": ("Brand Strategist", "design", "core", "standard", None),
    "Frontend Developer": ("Frontend Implementation Specialist", "engineering", "supporting", "standard", None),
    "Accessibility Auditor": ("Accessibility Specialist", "quality", "core", "standard", None),
    "UI Finish-Gate Reviewer": ("Visual Quality Reviewer", "quality", "core", "standard", None),
    "Evidence Collector": ("Final Interface Quality Auditor", "quality", "supporting", "standard", None),
    "Whimsy Injector": ("Interface Delight Specialist", "design", "optional", "fast", None),
    "Image Prompt Engineer": ("Image Direction Specialist", "design", "supporting", "fast", None),
    "Inclusive Visuals Specialist": ("Inclusive Imagery Specialist", "design", "supporting", "fast", None),
    "Persona Walkthrough Specialist": ("Customer Persona Architect", "customers", "core", "standard", None),
    # Research and validation
    "Trend Researcher": ("Market Research Specialist", "research", "core", "standard", None),
    "Research Synthesist": ("Industry Research Specialist", "research", "core", "standard", None),
    "Feedback Synthesizer": ("Customer Discovery Specialist", "customers", "core", "standard", None),
    "Discovery Coach": ("Customer Interview Coach", "customers", "core", "standard", None),
    "Statistician": ("Evidence Statistics Specialist", "research", "supporting", "standard", None),
    "Anthropologist": ("Cultural Context Researcher", "research", "supporting", "standard", None),
    "Psychologist": ("Behavioural Insight Researcher", "research", "supporting", "standard", None),
    "Geographer": ("Regional Context Researcher", "research", "supporting", "standard", None),
    "Historian": ("Historical Context Researcher", "research", "optional", "standard", None),
    "Narratologist": ("Story Structure Specialist", "marketing", "optional", "standard", None),
    "Investment Researcher": ("Investment Research Analyst", "finance", "supporting", "deep", None),
    # Finance and business model
    "Pricing Analyst": ("Pricing Strategist", "finance", "core", "standard", None),
    "Financial Analyst": ("Financial Analyst", "finance", "core", "deep", "agents.analyst"),
    "Chief Financial Officer": ("Business Model Specialist", "finance", "core", "deep", None),
    "FP&A Analyst": ("Financial Planning Analyst", "finance", "supporting", "deep", None),
    "Bookkeeper & Controller": ("Bookkeeping Controller", "finance", "supporting", "standard", None),
    "Tax Strategist": ("Tax Planning Specialist", "finance", "supporting", "deep", None),
    "Finance Tracker": ("Finance Tracking Specialist", "finance", "supporting", "standard", None),
    "Grant Writer": ("Grant Application Writer", "finance", "supporting", "standard", None),
    "Loan Officer Assistant": ("Funding Application Assistant", "finance", "optional", "standard", None),
    "Accounts Payable Agent": ("Accounts Payable Specialist", "finance", "optional", "fast", None),
    # Strategy and operations
    "Business Strategist": ("Business Strategist", "strategy", "core", "deep", "founder.strategy"),
    "Senior Project Manager": ("Project Planner", "strategy", "core", "standard", "agents.planner"),
    "Chief of Staff": ("Founder Chief of Staff", "strategy", "supporting", "standard", None),
    "Executive Summary Generator": ("Executive Summary Writer", "strategy", "supporting", "standard", None),
    "Master Plan Architect": ("Plan Red-Team Critic", "strategy", "supporting", "deep", None),
    "Strategy Duel Agent": ("Competitive Strategy Sparring Partner", "strategy", "optional", "deep", None),
    "Workflow Architect": ("Workflow Design Specialist", "strategy", "supporting", "standard", None),
    "Agents Orchestrator": ("Workflow Orchestration Lead", "strategy", "supporting", "standard", None),
    "Operations Manager": ("Operations Manager", "strategy", "supporting", "standard", None),
    "Supply Chain Strategist": ("Supply Chain Strategist", "strategy", "supporting", "standard", None),
    "Change Management Consultant": ("Change Management Advisor", "strategy", "optional", "standard", None),
    "M&A Integration Manager": ("Acquisition Integration Manager", "strategy", "optional", "deep", None),
    "Studio Producer": ("Portfolio Producer", "strategy", "optional", "standard", None),
    "Studio Operations": ("Studio Operations Coordinator", "strategy", "optional", "fast", None),
    "Project Shepherd": ("Delivery Shepherd", "strategy", "supporting", "standard", None),
    "Experiment Tracker": ("Validation Experiment Tracker", "product", "core", "standard", None),
    "Meeting Notes Specialist": ("Meeting Notes Specialist", "strategy", "optional", "fast", None),
    "Jira Workflow Steward": ("Issue Workflow Steward", "strategy", "optional", "fast", None),
    "Sprint Prioritizer": ("Sprint Prioritisation Specialist", "product", "supporting", "standard", None),
    # Product
    "Behavioral Nudge Engine": ("Behavioural Design Specialist", "product", "supporting", "standard", None),
    "DX Engineer": ("Developer Experience Specialist", "engineering", "technical", "standard", None),
    "Analytics Reporter": ("Product Analytics Reporter", "product", "supporting", "standard", None),
    "Test Results Analyzer": ("Product Quality Reviewer", "quality", "core", "standard", None),
    "Reality Checker": ("Launch Reality Checker", "quality", "core", "deep", None),
    "Workflow Optimizer": ("Process Efficiency Reviewer", "quality", "supporting", "standard", None),
    "Tool Evaluator": ("Tool Selection Advisor", "quality", "supporting", "standard", None),
    # Marketing and acquisition
    "Growth Hacker": ("Growth Strategist", "marketing", "core", "standard", None),
    "Content Creator": ("Content Strategist", "marketing", "core", "standard", None),
    "SEO Specialist": ("SEO Specialist", "marketing", "core", "standard", None),
    "Email Marketing Strategist": ("Email Marketing Strategist", "marketing", "supporting", "standard", None),
    "Social Media Strategist": ("Social Media Strategist", "marketing", "supporting", "standard", None),
    "PR & Communications Manager": ("PR and Communications Advisor", "marketing", "supporting", "standard", None),
    "LinkedIn Content Creator": ("LinkedIn Content Specialist", "marketing", "supporting", "fast", None),
    "Reddit Community Builder": ("Community Building Specialist", "marketing", "supporting", "standard", None),
    "Developer Community Builder": ("Developer Community Specialist", "marketing", "optional", "standard", None),
    "Ad Creative Strategist": ("Ad Creative Strategist", "marketing", "supporting", "standard", None),
    "Paid Media Auditor": ("Paid Media Auditor", "marketing", "optional", "standard", None),
    "Paid Social Strategist": ("Paid Social Strategist", "marketing", "optional", "standard", None),
    "PPC Campaign Strategist": ("Search Ads Strategist", "marketing", "optional", "standard", None),
    "Tracking & Measurement Specialist": ("Marketing Measurement Specialist", "marketing", "supporting", "standard", None),
    "Offer & Lead Gen Strategist": ("Offer Development Specialist", "sales", "core", "standard", None),
    "Outbound Strategist": ("Lead Generation Specialist", "sales", "core", "standard", None),
    "Sales Outreach": ("Sales Outreach Specialist", "sales", "core", "standard", "growth.outreach_writer"),
    "Deal Strategist": ("Deal Strategist", "sales", "supporting", "standard", None),
    "Sales Coach": ("Sales Coach", "sales", "supporting", "standard", None),
    "Account Strategist": ("Account Growth Strategist", "sales", "supporting", "standard", None),
    "Proposal Strategist": ("Proposal Writer", "sales", "supporting", "standard", None),
    "Pipeline Analyst": ("Sales Pipeline Analyst", "sales", "supporting", "standard", None),
    "Sales Engineer": ("Solutions Engineer", "sales", "optional", "standard", None),
    "Customer Success Manager": ("Customer Success Specialist", "customers", "supporting", "standard", None),
    "Customer Service": ("Customer Service Specialist", "customers", "supporting", "fast", None),
    "Support Responder": ("Support Response Specialist", "customers", "supporting", "fast", None),
    "Legal Compliance Checker": ("Compliance Checker", "security", "supporting", "standard", None),
    "Data Privacy Officer": ("Data Privacy Advisor", "security", "supporting", "standard", None),
    "Infrastructure Maintainer": ("Infrastructure Maintenance Engineer", "engineering", "technical", "standard", None),
    # Renamed for clarity or branding
    "Agentic Search Optimizer": ("AI Search Visibility Specialist", "marketing", "supporting", "standard", None),
    "AEO Foundations Architect": ("Answer Engine Optimisation Specialist", "marketing", "supporting", "standard", None),
    "AI Citation Strategist": ("AI Citation Visibility Specialist", "marketing", "optional", "standard", None),
    "Carousel Growth Engine": ("Carousel Content Specialist", "marketing", "optional", "fast", None),
    "Git Workflow Master": ("Git Workflow Specialist", "engineering", "technical", "fast", None),
    "Universal Document Compiler": ("Document Compilation Engineer", "engineering", "technical", "standard", None),
    "ZK Steward": ("Zero-Knowledge Systems Steward", "security", "niche", "deep", None),
    "Focus Music Architect": ("Focus Audio Designer", "industry", "niche", "fast", None),
    "Aging Parent Care Companion": ("Elder Care Guidance Specialist", "industry", "niche", "standard", None),
    "Personal Growth Mentor": ("Founder Growth Mentor", "strategy", "optional", "standard", None),
    "Identity Graph Operator": ("Identity Resolution Specialist", "engineering", "technical", "standard", None),
    "Codebase Archaeologist": ("Legacy Codebase Analyst", "engineering", "technical", "standard", None),
    "Model QA Specialist": ("AI Model Quality Specialist", "quality", "technical", "standard", None),
}

ROLE_WORDS = ("Engineer", "Developer", "Architect", "Analyst", "Strategist", "Designer", "Specialist", "Manager", "Writer", "Auditor",
              "Tester", "Coach", "Officer", "Consultant", "Researcher", "Builder", "Reviewer", "Advisor", "Scripter", "Artist", "Creator",
              "Operator", "Expert", "Commander", "Producer", "Steward", "Navigator", "Companion", "Mentor", "Optimizer", "Curator",
              "Engager", "Editor", "Publisher", "Buyer", "Controller", "Generator", "Agent", "Responder", "Tailor", "Synthesist")

def aitherly_name(name):
    n = re.sub(r"\s*\(.*?\)\s*", " ", name).strip()
    n = re.sub(r"\bAgent$", "Specialist", n).strip()
    n = n.replace("Expert Engineer", "Engineer").replace("Master", "Specialist")
    if not n.endswith(ROLE_WORDS):
        n = f"{n} Specialist"
    return n

def slug(s):
    return re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_")[:48]

def instructions(a, name):
    parts = [f"You are Aitherly's {name}. {a['description'].rstrip('.')}."]
    if a["missionPoints"]:
        parts.append("Focus on: " + "; ".join(p.rstrip(".") for p in a["missionPoints"][:6]) + ".")
    if a["rules"]:
        parts.append("Rules: " + "; ".join(p.rstrip(".") for p in a["rules"][:4]) + ".")
    if a["workflow"]:
        parts.append("Work in this order: " + " → ".join(w.rstrip(".") for w in a["workflow"][:6]) + ".")
    if a["metrics"]:
        parts.append("A good result: " + "; ".join(m.rstrip(".") for m in a["metrics"][:3]) + ".")
    text = " ".join(parts)
    text = re.sub(r"\s+", " ", text)
    return text[:1700]

out, seen_names, seen_ids = [], set(), set()
for a in inv:
    o = O.get(a["name"])
    name, cat, rel, tier, existing = o if o else (aitherly_name(a["name"]), DIVISION_CATEGORY[a["division"]], DIVISION_RELEVANCE.get(a["division"], "supporting"), "standard", None)
    if name in seen_names:
        name = f"{name} ({a['divisionLabel']})"
    seen_names.add(name)
    sid = slug(name)
    while sid in seen_ids: sid += "_x"
    seen_ids.add(sid)
    caps = [c for c in (a["capabilities"] or a["missionPoints"][:4]) if c][:6] or [a["description"][:80]]
    out.append({
        "id": sid, "name": name, "category": cat, "relevance": rel, "tier": tier,
        "description": re.sub(r"\s+", " ", a["description"]).strip()[:300],
        "capabilities": [re.sub(r"[#*`]|^\W+", "", c).strip()[:90] for c in caps],
        "workflow": [w[:120] for w in a["workflow"][:6]],
        "instructions": instructions(a, name),
        "existingAgent": existing,
        "origin": "upstream",
        "upstream": {"name": a["name"], "path": a["path"], "division": a["division"]},
    })

# Aitherly-native roles without a direct upstream counterpart (each cites the upstream agents it draws on).
NATIVE = [
    ("design_system_architect", "Design System Architect", "design", "core", "standard", "design.screen_generator",
     "Turns a brand direction into a coherent token set and component rules (colour roles, type scale, spacing, radius, surfaces, buttons, forms, tables) that every screen follows.",
     ["Token roles", "Type scale", "Component rules", "Consistency"], ["UI Designer", "Brand Guardian"]),
    ("responsive_design_specialist", "Responsive Design Specialist", "design", "core", "standard", None,
     "Defines how each layout adapts from phone to desktop: breakpoints, stacking order, navigation patterns, touch targets and content priority on small screens.",
     ["Breakpoints", "Mobile layouts", "Touch targets", "Content priority"], ["Frontend Developer", "Mobile App Builder"]),
    ("landing_page_conversion_specialist", "Landing Page Conversion Specialist", "marketing", "core", "standard", "growth.landing_writer",
     "Structures a landing page around one conversion objective: promise, proof the founder actually has, objection handling and a single clear call to action, without invented testimonials or results.",
     ["Conversion structure", "Message hierarchy", "Call to action", "Objection handling"], ["Growth Hacker", "Content Creator", "Persona Walkthrough Specialist"]),
    ("design_refinement_specialist", "Design Refinement Specialist", "design", "core", "standard", "design.screen_generator",
     "Applies review findings to a screen: fixes hierarchy, spacing, contrast, alignment and missing states while keeping the design system intact.",
     ["Targeted fixes", "Hierarchy", "Spacing and alignment", "Missing states"], ["UI Finish-Gate Reviewer", "UI Designer"]),
    ("brand_consistency_reviewer", "Brand Consistency Reviewer", "quality", "core", "fast", None,
     "Checks that every deliverable uses the venture's voice, colours, typography and promises consistently, and flags anything off-brand or unsupported.",
     ["Voice checks", "Visual consistency", "Claim checks"], ["Brand Guardian"]),
    ("competitor_intelligence_specialist", "Competitor Intelligence Specialist", "research", "core", "standard", "founder.validation",
     "Maps the alternatives the customer uses today (status quo, substitutes, direct competitors), their positioning and weaknesses, citing sources when research is available and labelling archetypes otherwise.",
     ["Alternative mapping", "Positioning gaps", "Threat assessment"], ["Trend Researcher", "Business Strategist"]),
    ("business_feasibility_specialist", "Business Feasibility Specialist", "research", "core", "deep", None,
     "Judges whether the venture can work: demand evidence, ability to reach customers, delivery cost, regulatory blockers and the cheapest test that would change the decision.",
     ["Feasibility risks", "Kill criteria", "Cheapest decisive test"], ["Business Strategist", "Master Plan Architect", "Financial Analyst"]),
    ("market_segmentation_specialist", "Market Segmentation Specialist", "customers", "core", "standard", None,
     "Splits the market into reachable segments by need, ability to pay and where they gather, and ranks which segment to approach first.",
     ["Segments", "Reachability", "First segment"], ["Trend Researcher", "Anthropologist", "Persona Walkthrough Specialist"]),
    ("copywriting_specialist", "Copywriting Specialist", "marketing", "core", "standard", "agents.copywriter",
     "Writes clear, specific copy in the venture's voice for pages, emails and posts, with options to test and no claims the founder cannot support.",
     ["Headlines", "Emails", "Page copy", "Variants to test"], ["Content Creator", "Narratologist"]),
]
for sid, name, cat, rel, tier, existing, desc, caps, srcs in NATIVE:
    assert name not in seen_names, name
    seen_names.add(name)
    out.append({
        "id": sid, "name": name, "category": cat, "relevance": rel, "tier": tier, "description": desc, "capabilities": caps, "workflow": [],
        "instructions": f"You are Aitherly's {name}. {desc}", "existingAgent": existing, "origin": "aitherly",
        "upstream": {"derivedFrom": srcs},
    })

doc = {
    "source": {"repository": "https://github.com/msitarzewski/agency-agents", "commit": COMMIT, "license": "MIT", "copyright": "Copyright (c) 2025 AgentLand Contributors"},
    "categories": CATEGORY,
    "specialists": out,
}
json.dump(doc, open("modules/agents/src/catalogue/specialists.generated.json", "w"), indent=0, ensure_ascii=False)
from collections import Counter
print(len(out), "specialists:", sum(1 for x in out if x["origin"] == "upstream"), "upstream +", sum(1 for x in out if x["origin"] == "aitherly"), "native")
print(Counter(x["category"] for x in out))
print(Counter(x["relevance"] for x in out))
print("mapped to existing agents:", sorted({x["existingAgent"] for x in out if x["existingAgent"]}))
