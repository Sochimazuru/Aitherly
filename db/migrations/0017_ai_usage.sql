-- 0017 Real AI inference: usage and cost accounting.
-- Append-only. Adds cost attribution to infra.usage_event, an effective-dated model price
-- table (a price change is a new row, never an edit), and a definer function for the
-- platform-wide daily spend guard (RLS hides other workspaces' rows from app roles).
SET ROLE aitherly_owner;

ALTER TABLE infra.usage_event
  ADD COLUMN task               text,
  ADD COLUMN feature            text,
  ADD COLUMN user_id            uuid,
  ADD COLUMN cache_read_tokens  integer NOT NULL DEFAULT 0,
  ADD COLUMN cache_write_tokens integer NOT NULL DEFAULT 0,
  ADD COLUMN cost_usd_micros    bigint  NOT NULL DEFAULT 0 CHECK (cost_usd_micros >= 0),
  ADD COLUMN price_id           bigint,
  ADD COLUMN request_id         text;
CREATE INDEX usage_event_ws_feature_idx ON infra.usage_event(workspace_id, feature, at);

-- Provider list prices per million tokens, in USD. Global reference data (not tenant data).
CREATE TABLE infra.model_price (
  id                      bigserial PRIMARY KEY,
  provider                text NOT NULL,
  model                   text NOT NULL,
  effective_from          timestamptz NOT NULL,
  input_usd_per_mtok      numeric(12,4) NOT NULL CHECK (input_usd_per_mtok >= 0),
  output_usd_per_mtok     numeric(12,4) NOT NULL CHECK (output_usd_per_mtok >= 0),
  cache_write_usd_per_mtok numeric(12,4) NOT NULL CHECK (cache_write_usd_per_mtok >= 0),
  cache_read_usd_per_mtok numeric(12,4) NOT NULL CHECK (cache_read_usd_per_mtok >= 0),
  -- Some models charge more above an input size (e.g. Claude Haiku 5.5 above 100K tokens).
  long_context_threshold  integer,
  long_input_usd_per_mtok  numeric(12,4),
  long_output_usd_per_mtok numeric(12,4),
  source                  text NOT NULL,
  created_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, model, effective_from)
);
ALTER TABLE infra.usage_event ADD FOREIGN KEY (price_id) REFERENCES infra.model_price(id);

-- Anthropic first-party list prices as published (cached 2026-11-03). Cache writes are
-- priced at 1.25x input (5-minute TTL), cache reads as published. Verify against the
-- provider's pricing page before relying on them for invoicing; add a new row to change.
INSERT INTO infra.model_price(provider, model, effective_from, input_usd_per_mtok, output_usd_per_mtok,
  cache_write_usd_per_mtok, cache_read_usd_per_mtok, long_context_threshold, long_input_usd_per_mtok, long_output_usd_per_mtok, source) VALUES
 ('anthropic', 'claude-haiku-5-5',  '2026-11-03', 0.10,  0.50, 0.125, 0.01, 100000, 0.50, 2.50, 'Anthropic list price, cached 2026-11-03; cache rates derived (1.25x write, 0.1x read)'),
 ('anthropic', 'claude-sonnet-5-5', '2026-11-03', 2.00, 10.00, 2.50,  0.10, NULL, NULL, NULL, 'Anthropic list price, cached 2026-11-03'),
 ('anthropic', 'claude-opus-5-5',   '2026-11-03', 4.00, 20.00, 5.00,  0.20, NULL, NULL, NULL, 'Anthropic list price, cached 2026-11-03'),
 ('anthropic', 'claude-sonnet-5',   '2026-11-03', 2.00, 10.00, 2.50,  0.20, NULL, NULL, NULL, 'Anthropic list price, cached 2026-11-03; cache rates derived (1.25x write, 0.1x read); fallback target'),
 ('anthropic', 'claude-opus-4-8',   '2026-11-03', 5.00, 25.00, 6.25,  0.50, NULL, NULL, NULL, 'Anthropic list price, cached 2026-11-03; cache rates derived (1.25x write, 0.1x read); fallback target')
ON CONFLICT DO NOTHING;

GRANT SELECT ON infra.model_price TO app_infra, app_runtime, app_core;

-- Platform-wide spend since a moment, in micro-USD, platform key only (BYOK is the
-- customer's own bill). Definer: returns one number, never rows.
CREATE FUNCTION infra.platform_ai_spend_since(p_since timestamptz) RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
  SELECT coalesce(sum(cost_usd_micros), 0)::bigint FROM infra.usage_event
  WHERE at >= p_since AND key_source = 'platform' AND NOT mock
$$;
REVOKE ALL ON FUNCTION infra.platform_ai_spend_since(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION infra.platform_ai_spend_since(timestamptz) TO app_runtime;

RESET ROLE;
