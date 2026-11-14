# Unit economics: AI contribution margin (target 70%)

Contribution margin per credit = (net revenue per credit − AI cost per credit) / net revenue per credit.
Fixed costs (hosting, staff) are excluded; they are covered by contribution.

## Inputs (from the repository, 14 November 2026)

| Item | Value | Source |
|---|---|---|
| Builder | $24 / 600 credits = $0.0400 per credit | `db/migrations/0008_reference_data.sql` |
| Studio | $79 / 2,000 credits = $0.0395 per credit | same |
| Top-up 250 | $12 / 250 = $0.0480 per credit | same |
| Top-up 1,000 | $39 / 1,000 = $0.0390 per credit (lowest) | same |
| Credit cost of a step | fast 1, standard 2, deep 4; simulated buyer 1 | `billing.price_catalog`, `TIER_CREDITS` |
| Payment fee (planning figure) | 3.9% (Paystack international card rate; local cards are cheaper) | Paystack published pricing, to confirm for the merchant account |
| Net revenue per credit (worst case) | $0.0390 × (1 − 0.039) = **$0.0375** | |
| Model prices per million tokens (in / out) | Haiku 5.5 $0.10 / $0.50; Sonnet 5.5 $2 / $10; Opus 5.5 $4 / $20 | `infra.model_price` (migration 0017) |

**70% target ⇒ AI cost per credit ≤ 0.30 × $0.0375 = $0.01125**, i.e. at most $0.011 for a fast
step, $0.0225 for a standard step and $0.045 for a deep step.

## Estimated cost per step (before measurement)

Token counts are estimates from the task prompts (system prompt + data rules ≈ 800–1,000 tokens,
venture data 1,000–2,500 tokens) and expected output sizes. Adaptive thinking tokens are billed as
output, so effort drives cost. **These are estimates, not measurements**: no real model call has
been made yet (staging runs offline responders).

| Task (tier, model, effort) | Input | Output incl. thinking | Cost | Revenue (net) | Margin |
|---|---|---|---|---|---|
| Buyer answer, route, plan screens (fast, Haiku, low) | 2,500 | 1,500 | $0.0010 | $0.0375 | **97%** |
| Analysis, strategy, copy (standard, Sonnet, medium) | 3,000 | 2,500 | $0.031 | $0.075 | **59%** ✗ |
| Same at effort **low** | 3,000 | 1,200 | $0.018 | $0.075 | **76%** ✓ |
| Plan summary (deep, Opus, high) | 4,000 | 2,500 | $0.066 | $0.150 | **56%** ✗ |
| Design screen (deep, Opus, high) | 3,500 | 10,000 | $0.214 | $0.150 | **−43%** ✗ |
| Design screen on Sonnet, effort low | 3,500 | 6,000 | $0.067 | $0.150 | **55%** ✗ |
| Design screen on Sonnet, low, priced at 6 credits | 3,500 | 6,000 | $0.067 | $0.225 | **70%** ✓ |

Free Starter plan: 150 credits a month are a cost with no revenue. If fully used on standard
steps at effort low: 75 × $0.018 ≈ **$1.35 per active free workspace per month** (acquisition cost).

## Result

At the current configuration the 70% target **fails** for standard and deep steps, and design
screens lose money. Fast steps are far above target.

## Changes made (internal, no price change)

- None to prices. Effort per tier and model per tier are configuration: `AI_MODEL_FAST`,
  `AI_MODEL_STANDARD`, `AI_MODEL_DEEP` (env), effort in `TIER_EFFORT` and per task in
  `modules/*/src/prompts.ts`.
- Every real call records tokens, cache tokens and micro-USD cost in `infra.usage_event`
  (priced from the effective-dated `infra.model_price`), so margins are measured, not assumed.
  The admin dashboard shows contribution margin by feature and flags anything under 70%.
- Daily spend caps per workspace and platform-wide (`AI_WORKSPACE_DAILY_USD`,
  `AI_PLATFORM_DAILY_USD`) limit the downside while measuring.

## Recommendations (decision for the founder; public prices unchanged until approved)

1. **Set standard-tier effort to `low`** for the structured tasks (analysis, strategy, copy,
   outreach). Expected margin ≈ 76%. Quality check: run the eval below before switching.
2. **Design screens**: generate with Sonnet 5.5 at effort low (set `AI_MODEL_DEEP=claude-sonnet-5-5`
   or move `design.screen` to the standard tier) **and** price a screen at 6 credits (a new
   `model.design_screen` catalog action), or keep Opus and price a screen at 20 credits. Either is a
   public price change and needs approval.
3. **Plan summary**: run on the standard tier (Sonnet, low): ≈ $0.012 per call, 84% at 4 credits.
4. **Measure before launch**: with an approved budget (about $5), run each task 10 times on a
   realistic venture with the live key, read `infra.usage_event`, and replace the estimates above
   with measured cost per task. Re-check monthly and whenever model prices change (add a new
   `infra.model_price` row; never edit old ones).
5. **Prompt caching**: system prompts are already sent with `cache_control`; they become cacheable
   once a task's stable prefix exceeds the model's minimum cache size. Expected effect is small
   because output dominates cost.
