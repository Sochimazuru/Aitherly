-- 0008 Reference data. Plans and prices are DEMO CONFIGURATION for local development:
-- no payment provider is connected and nothing is ever charged.
SET ROLE aitherly_owner;

INSERT INTO billing.plan(key, name, monthly_credits, price_cents, byok, features, quotas, position) VALUES
 ('starter', 'Starter', 150, 0, false,
  '["founder","design","agents","growth"]', '{"published_pages":1,"panel_size_max":20,"design_spaces":2}', 1),
 ('builder', 'Builder', 600, 2400, true,
  '["founder","design","agents","growth","byok","exports"]', '{"published_pages":3,"panel_size_max":50,"design_spaces":10}', 2),
 ('studio', 'Studio', 2000, 7900, true,
  '["founder","design","agents","growth","byok","exports","team"]', '{"published_pages":10,"panel_size_max":100,"design_spaces":50}', 3)
ON CONFLICT (key) DO NOTHING;

INSERT INTO billing.topup(key, name, credits, price_cents, expires_days) VALUES
 ('credits_250', '250 credits', 250, 1200, 90),
 ('credits_1000', '1,000 credits', 1000, 3900, NULL)
ON CONFLICT (key) DO NOTHING;

INSERT INTO billing.price_catalog(action, credits, pricing, description) VALUES
 ('model.fast', 1, 'per_step', 'One fast model step (classification, short drafts)'),
 ('model.standard', 2, 'per_step', 'One standard model step (analysis, screen edits)'),
 ('model.deep', 4, 'per_step', 'One deep model step (full screens, plan synthesis)'),
 ('panel.buyer', 1, 'per_child', 'One simulated buyer answer'),
 ('compute', 0, 'free', 'Deterministic calculation, no model call')
ON CONFLICT (action) DO NOTHING;

RESET ROLE;
