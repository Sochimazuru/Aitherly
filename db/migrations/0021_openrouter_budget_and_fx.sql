-- 0021 OpenRouter as the AI gateway, a hard shared monthly AI ceiling, and USD prices collected in NGN.
-- Append-only: new columns, tables, functions and reference rows; nothing existing is dropped or rewritten
-- except one CHECK constraint widened to accept OpenRouter keys.
SET ROLE aitherly_owner;

-- ── AI providers ─────────────────────────────────────────────────────────────────
-- Bring-your-own-key: OpenRouter keys (the only live gateway). Earlier provider values stay valid.
ALTER TABLE core.ai_provider_setting DROP CONSTRAINT ai_provider_setting_provider_check;
ALTER TABLE core.ai_provider_setting ADD CONSTRAINT ai_provider_setting_provider_check
  CHECK (provider IN ('openai','anthropic','gemini','openrouter'));

-- Usage attribution: billed reasoning tokens, the endpoint that served the call, and where the cost came from.
ALTER TABLE infra.usage_event ADD COLUMN reasoning_tokens integer NOT NULL DEFAULT 0 CHECK (reasoning_tokens >= 0);
ALTER TABLE infra.usage_event ADD COLUMN served_provider text;
ALTER TABLE infra.usage_event ADD COLUMN cost_source text NOT NULL DEFAULT 'none'
  CHECK (cost_source IN ('provider','price_table','none'));

-- OpenRouter prices: the highest price among each model's zero-data-retention endpoints that support
-- structured outputs (OpenRouter /api/v1/endpoints/zdr, fetched 2026-11-15). Used to size budget
-- reservations and as a fallback; recorded spend uses OpenRouter's own per-request cost when reported.
INSERT INTO infra.model_price(provider, model, effective_from, input_usd_per_mtok, output_usd_per_mtok,
  cache_write_usd_per_mtok, cache_read_usd_per_mtok, long_context_threshold, long_input_usd_per_mtok, long_output_usd_per_mtok, source) VALUES
 ('openrouter', 'anthropic/claude-haiku-5.5',   '2026-11-15', 0.11, 0.55, 0.1375, 0.011, 100000, 0.55, 2.75, 'OpenRouter ZDR endpoints (Google Vertex), max regional list price, fetched 2026-11-15'),
 ('openrouter', 'google/gemini-3.1-flash-lite', '2026-11-15', 0.45, 2.70, 0.15,   0.045, NULL, NULL, NULL, 'OpenRouter ZDR endpoints (Google Vertex incl. priority tier), max list price, fetched 2026-11-15'),
 ('openrouter', 'anthropic/claude-sonnet-5.5',  '2026-11-15', 2.20, 11.00, 2.75,  0.11,  NULL, NULL, NULL, 'OpenRouter ZDR endpoints (Google Vertex), max regional list price, fetched 2026-11-15'),
 ('openrouter', 'anthropic/claude-opus-5.5',    '2026-11-15', 4.40, 22.00, 5.50,  0.22,  NULL, NULL, NULL, 'OpenRouter ZDR endpoints (Google Vertex), max regional list price, fetched 2026-11-15')
ON CONFLICT DO NOTHING;

-- ── Hard monthly ceiling for platform-funded AI (shared by every web and worker process) ─────
-- One row per UTC calendar month. A call reserves its worst-case cost before it is sent; the
-- reservation succeeds only if spent + reserved + this call fits under the limit, checked and taken
-- in one UPDATE on the month row (row lock), so concurrent processes cannot overspend. Settling moves
-- the reservation to spent at the actual cost. BYOK calls never reserve: they are the customer's bill.
CREATE TABLE infra.ai_budget_month (
  month            date PRIMARY KEY,
  limit_micros     bigint NOT NULL CHECK (limit_micros >= 0),
  reserved_micros  bigint NOT NULL DEFAULT 0 CHECK (reserved_micros >= 0),
  spent_micros     bigint NOT NULL DEFAULT 0 CHECK (spent_micros >= 0),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE infra.ai_budget_reservation (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month            date NOT NULL REFERENCES infra.ai_budget_month(month),
  reserved_micros  bigint NOT NULL CHECK (reserved_micros > 0),
  actual_micros    bigint CHECK (actual_micros >= 0),
  status           text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','settled','expired')),
  workspace_id     uuid,
  run_id           uuid,
  model            text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  settled_at       timestamptz
);
CREATE INDEX ai_budget_reservation_open_idx ON infra.ai_budget_reservation(created_at) WHERE status = 'reserved';
CREATE TABLE infra.ai_budget_alert (
  month         date NOT NULL,
  threshold_pct integer NOT NULL CHECK (threshold_pct IN (50, 80, 100)),
  at            timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (month, threshold_pct)
);
-- Platform-wide accounting, no tenant data: RLS on with no policies, reachable only through the definer functions below.
ALTER TABLE infra.ai_budget_month ENABLE ROW LEVEL SECURITY;       ALTER TABLE infra.ai_budget_month FORCE ROW LEVEL SECURITY;
ALTER TABLE infra.ai_budget_reservation ENABLE ROW LEVEL SECURITY; ALTER TABLE infra.ai_budget_reservation FORCE ROW LEVEL SECURITY;
ALTER TABLE infra.ai_budget_alert ENABLE ROW LEVEL SECURITY;       ALTER TABLE infra.ai_budget_alert FORCE ROW LEVEL SECURITY;

CREATE FUNCTION infra.ai_budget_reserve(p_limit_micros bigint, p_micros bigint, p_workspace uuid, p_run uuid, p_model text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
DECLARE m date := date_trunc('month', now() AT TIME ZONE 'UTC')::date; rid uuid;
BEGIN
  IF p_micros IS NULL OR p_micros <= 0 THEN RAISE EXCEPTION 'reservation must be positive'; END IF;
  INSERT INTO infra.ai_budget_month(month, limit_micros) VALUES (m, p_limit_micros) ON CONFLICT (month) DO NOTHING;
  UPDATE infra.ai_budget_month SET reserved_micros = reserved_micros + p_micros, limit_micros = p_limit_micros, updated_at = now()
   WHERE month = m AND spent_micros + reserved_micros + p_micros <= p_limit_micros;
  IF NOT FOUND THEN RETURN NULL; END IF;
  INSERT INTO infra.ai_budget_reservation(month, reserved_micros, workspace_id, run_id, model)
  VALUES (m, p_micros, p_workspace, p_run, left(p_model, 120)) RETURNING id INTO rid;
  RETURN rid;
END $$;

-- Actual cost NULL (unknown, e.g. a timeout that may have been billed) keeps the whole reservation as spent.
CREATE FUNCTION infra.ai_budget_settle(p_id uuid, p_actual_micros bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
DECLARE r infra.ai_budget_reservation%ROWTYPE; amt bigint;
BEGIN
  SELECT * INTO r FROM infra.ai_budget_reservation WHERE id = p_id AND status = 'reserved' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  -- NULL (unknown cost) keeps the whole reservation. (GREATEST ignores NULLs, so it is not used on NULL.)
  amt := CASE WHEN p_actual_micros IS NULL THEN r.reserved_micros ELSE GREATEST(p_actual_micros, 0) END;
  UPDATE infra.ai_budget_reservation SET status = 'settled', actual_micros = amt, settled_at = now() WHERE id = p_id;
  UPDATE infra.ai_budget_month SET reserved_micros = reserved_micros - r.reserved_micros, spent_micros = spent_micros + amt, updated_at = now()
   WHERE month = r.month;
END $$;

-- Reservations left open by a crashed process count as spent at their full reserved amount.
CREATE FUNCTION infra.ai_budget_expire(p_older_than interval)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT id, month, reserved_micros FROM infra.ai_budget_reservation
            WHERE status = 'reserved' AND created_at < now() - p_older_than FOR UPDATE SKIP LOCKED LOOP
    UPDATE infra.ai_budget_reservation SET status = 'expired', actual_micros = r.reserved_micros, settled_at = now() WHERE id = r.id;
    UPDATE infra.ai_budget_month SET reserved_micros = reserved_micros - r.reserved_micros, spent_micros = spent_micros + r.reserved_micros, updated_at = now()
     WHERE month = r.month;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- Thresholds (50/80/100 %) newly crossed this month, each returned once (the first caller records it).
CREATE FUNCTION infra.ai_budget_crossed()
RETURNS SETOF integer LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
  INSERT INTO infra.ai_budget_alert(month, threshold_pct)
  SELECT b.month, t.pct FROM infra.ai_budget_month b CROSS JOIN (VALUES (50), (80), (100)) t(pct)
   WHERE b.month = date_trunc('month', now() AT TIME ZONE 'UTC')::date AND b.limit_micros > 0
     AND b.spent_micros * 100 >= b.limit_micros * t.pct
  ON CONFLICT DO NOTHING
  RETURNING threshold_pct
$$;

CREATE FUNCTION infra.ai_budget_status()
RETURNS TABLE (month date, limit_micros bigint, spent_micros bigint, reserved_micros bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
  SELECT b.month, b.limit_micros, b.spent_micros, b.reserved_micros FROM infra.ai_budget_month b
   WHERE b.month = date_trunc('month', now() AT TIME ZONE 'UTC')::date
$$;

REVOKE ALL ON FUNCTION infra.ai_budget_reserve(bigint, bigint, uuid, uuid, text), infra.ai_budget_settle(uuid, bigint),
  infra.ai_budget_expire(interval), infra.ai_budget_crossed(), infra.ai_budget_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION infra.ai_budget_reserve(bigint, bigint, uuid, uuid, text), infra.ai_budget_settle(uuid, bigint),
  infra.ai_budget_expire(interval), infra.ai_budget_crossed(), infra.ai_budget_status() TO app_runtime;
GRANT EXECUTE ON FUNCTION infra.ai_budget_status() TO app_admin;

-- ── Payments: USD prices, collected in NGN at a locked, recorded exchange rate ───────────
-- Customer-facing prices are the existing USD catalogue (billing.plan / billing.topup price_cents), unchanged.
INSERT INTO billing.plan_price(plan_key, currency, interval, amount_minor, status, price_version, note)
SELECT key, 'USD', 'monthly', price_cents, 'approved', '2026-11-15', 'USD catalogue price (display and pricing currency)'
  FROM billing.plan WHERE price_cents > 0
ON CONFLICT DO NOTHING;
INSERT INTO billing.topup_price(topup_key, currency, amount_minor, status, price_version)
SELECT key, 'USD', price_cents, 'approved', '2026-11-15' FROM billing.topup WHERE price_cents > 0
ON CONFLICT DO NOTHING;

-- Exchange-rate cache shared by every process (reference data, no personal data).
CREATE TABLE billing.fx_rate (
  id                 bigserial PRIMARY KEY,
  provider           text NOT NULL,
  base               text NOT NULL CHECK (base ~ '^[A-Z]{3}$'),
  quote              text NOT NULL CHECK (quote ~ '^[A-Z]{3}$'),
  rate               numeric(20,8) NOT NULL CHECK (rate > 0),
  source_updated_at  timestamptz,
  fetched_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX fx_rate_latest_idx ON billing.fx_rate(base, quote, fetched_at DESC);
GRANT SELECT, INSERT ON billing.fx_rate TO app_billing;
GRANT USAGE ON SEQUENCE billing.fx_rate_id_seq TO app_billing;
GRANT SELECT ON billing.fx_rate TO app_core;

-- Each payment records the price it was for and the rate locked at checkout.
ALTER TABLE billing.payment ADD COLUMN price_currency text CHECK (price_currency ~ '^[A-Z]{3}$');
ALTER TABLE billing.payment ADD COLUMN price_amount_minor bigint CHECK (price_amount_minor >= 0);
ALTER TABLE billing.payment ADD COLUMN fx_rate numeric(20,8) CHECK (fx_rate > 0);
ALTER TABLE billing.payment ADD COLUMN fx_provider text;
ALTER TABLE billing.payment ADD COLUMN fx_fetched_at timestamptz;
ALTER TABLE billing.payment ADD COLUMN fx_source_updated_at timestamptz;

RESET ROLE;
