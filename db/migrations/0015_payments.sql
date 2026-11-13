-- 0015 Real payment providers (Paystack first, Flutterwave ready): payments, refunds,
-- provider plan codes, per-currency plan prices, subscription lifecycle fields, and a
-- database-level guard so one database only ever holds test OR live payment data.
--
-- Entitlements and credits are granted only by billing.apply_* functions called after
-- server-side verification with the provider (never from a browser redirect).
SET ROLE aitherly_owner;

-- One payment mode per database. The first real-provider call records it; a later process
-- configured with the other mode refuses to start payment operations (fail safe).
CREATE TABLE billing.payment_environment (
  singleton  boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  mode       text NOT NULL CHECK (mode IN ('test','live')),
  set_at     timestamptz NOT NULL DEFAULT now()
);

-- Prices per plan and currency. Draft prices may be used in test mode only; live checkout
-- requires status = 'approved' (owner approval of the pricing report).
CREATE TABLE billing.plan_price (
  plan_key      text NOT NULL REFERENCES billing.plan(key),
  currency      text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  amount_minor  bigint NOT NULL CHECK (amount_minor >= 0),
  interval      text NOT NULL DEFAULT 'monthly' CHECK (interval IN ('monthly','annually')),
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','retired')),
  price_version text NOT NULL,
  note          text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_key, currency, interval)
);

CREATE TABLE billing.topup_price (
  topup_key     text NOT NULL REFERENCES billing.topup(key),
  currency      text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  amount_minor  bigint NOT NULL CHECK (amount_minor > 0),
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','retired')),
  price_version text NOT NULL,
  PRIMARY KEY (topup_key, currency)
);

-- Provider-side plan codes (e.g. Paystack PLN_xxx), separate for test and live.
CREATE TABLE billing.provider_plan (
  provider      text NOT NULL,
  mode          text NOT NULL CHECK (mode IN ('test','live')),
  plan_key      text NOT NULL REFERENCES billing.plan(key),
  currency      text NOT NULL,
  interval      text NOT NULL DEFAULT 'monthly',
  amount_minor  bigint NOT NULL,
  provider_code text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, mode, plan_key, currency, interval, amount_minor)
);

-- One row per checkout attempt. Status changes only after provider verification.
CREATE TABLE billing.payment (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  provider         text NOT NULL,
  mode             text NOT NULL CHECK (mode IN ('test','live','mock')),
  reference        text NOT NULL UNIQUE,
  kind             text NOT NULL CHECK (kind IN ('subscription','renewal','topup')),
  plan_key         text REFERENCES billing.plan(key),
  topup_key        text REFERENCES billing.topup(key),
  amount_minor     bigint NOT NULL CHECK (amount_minor >= 0),
  currency         text NOT NULL,
  fees_minor       bigint,
  status           text NOT NULL DEFAULT 'initialized'
                   CHECK (status IN ('initialized','success','failed','abandoned','refunded','partially_refunded')),
  refunded_minor   bigint NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0),
  provider_txn_id  text,
  channel          text,
  customer_email   text,
  failure_reason   text,
  created_by       uuid REFERENCES core."user"(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  verified_at      timestamptz,
  paid_at          timestamptz,
  UNIQUE (id, workspace_id),
  CHECK (refunded_minor <= amount_minor)
);
CREATE INDEX payment_ws_idx ON billing.payment(workspace_id, created_at DESC);

CREATE TABLE billing.refund (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id       uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  payment_id         uuid NOT NULL,
  provider_refund_id text,
  amount_minor       bigint NOT NULL CHECK (amount_minor > 0),
  status             text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processed','failed')),
  credits_reversed   integer NOT NULL DEFAULT 0,
  reason             text NOT NULL DEFAULT '',
  created_at         timestamptz NOT NULL DEFAULT now(),
  processed_at       timestamptz,
  FOREIGN KEY (payment_id, workspace_id) REFERENCES billing.payment(id, workspace_id)
);
CREATE UNIQUE INDEX refund_provider_uk ON billing.refund(provider_refund_id) WHERE provider_refund_id IS NOT NULL;

-- Subscription lifecycle fields.
ALTER TABLE billing.subscription DROP CONSTRAINT subscription_status_check;
ALTER TABLE billing.subscription ADD CONSTRAINT subscription_status_check
  CHECK (status IN ('active','trialing','past_due','non_renewing','cancelled'));
ALTER TABLE billing.subscription
  ADD COLUMN mode text NOT NULL DEFAULT 'mock' CHECK (mode IN ('mock','test','live')),
  ADD COLUMN provider_customer_code text,
  ADD COLUMN provider_subscription_code text,
  ADD COLUMN provider_email_token text,
  ADD COLUMN next_payment_at timestamptz,
  ADD COLUMN grace_until timestamptz,
  ADD COLUMN cancelled_at timestamptz;

-- Webhook log: outcome and mode for audit and replay protection.
ALTER TABLE billing.provider_event
  ADD COLUMN mode text,
  ADD COLUMN outcome text,
  ADD COLUMN processed_at timestamptz;
GRANT UPDATE (outcome, processed_at) ON billing.provider_event TO app_billing;

SELECT core.apply_tenant_policy('billing.payment');
SELECT core.apply_tenant_policy('billing.refund');
INSERT INTO core.tenant_table VALUES ('billing.payment','billing'),('billing.refund','billing');

GRANT SELECT, INSERT, UPDATE ON billing.payment, billing.refund TO app_billing;
GRANT SELECT ON billing.payment, billing.refund TO app_core;
GRANT SELECT, INSERT ON billing.provider_plan, billing.payment_environment TO app_billing;
GRANT SELECT ON billing.plan_price, billing.topup_price TO app_billing, app_core;
GRANT UPDATE (plan_key, status, provider, provider_ref, mode, provider_customer_code, provider_subscription_code,
  provider_email_token, next_payment_at, grace_until, cancelled_at, period_start, period_end, updated_at)
  ON billing.subscription TO app_billing;

-- Webhooks arrive without a workspace context: resolve a payment reference to its workspace.
CREATE FUNCTION billing.payment_workspace(p_reference text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
  SELECT workspace_id FROM billing.payment WHERE reference = p_reference
$$;
CREATE FUNCTION billing.subscription_workspace(p_provider text, p_code text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
  SELECT workspace_id FROM billing.subscription WHERE provider = p_provider AND provider_subscription_code = p_code
$$;
-- Customer codes are created per workspace (one billing customer per workspace email + workspace).
CREATE FUNCTION billing.customer_workspace(p_provider text, p_code text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
  SELECT workspace_id FROM billing.subscription WHERE provider = p_provider AND provider_customer_code = p_code
  ORDER BY updated_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION billing.payment_workspace(text), billing.subscription_workspace(text, text),
  billing.customer_workspace(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION billing.payment_workspace(text), billing.subscription_workspace(text, text),
  billing.customer_workspace(text, text) TO app_billing;

-- Webhook event dedup must work before the workspace is known.
CREATE FUNCTION billing.record_provider_event(p_provider text, p_event_id text, p_type text, p_mode text, p_payload jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
BEGIN
  INSERT INTO billing.provider_event(provider, event_id, type, mode, payload) VALUES (p_provider, p_event_id, p_type, p_mode, p_payload)
  ON CONFLICT DO NOTHING;
  RETURN FOUND;
END $$;
CREATE FUNCTION billing.finish_provider_event(p_provider text, p_event_id text, p_workspace uuid, p_outcome text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
  UPDATE billing.provider_event SET workspace_id = p_workspace, outcome = p_outcome, processed_at = now()
  WHERE provider = p_provider AND event_id = p_event_id
$$;
-- A failed handler releases the event so the provider's retry is processed.
CREATE FUNCTION billing.forget_provider_event(p_provider text, p_event_id text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
  DELETE FROM billing.provider_event WHERE provider = p_provider AND event_id = p_event_id AND processed_at IS NULL
$$;
REVOKE ALL ON FUNCTION billing.record_provider_event(text,text,text,text,jsonb), billing.finish_provider_event(text,text,uuid,text),
  billing.forget_provider_event(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION billing.record_provider_event(text,text,text,text,jsonb), billing.finish_provider_event(text,text,uuid,text),
  billing.forget_provider_event(text,text) TO app_billing;

-- Worker sweep: workspaces whose paid period ended without renewal or whose grace period expired.
-- Returns ids only; each workspace is then processed under its own RLS context.
CREATE FUNCTION billing.subscriptions_due() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
  SELECT workspace_id FROM billing.subscription
  WHERE (status = 'non_renewing' AND period_end <= current_date) OR (status = 'past_due' AND grace_until <= now())
$$;
REVOKE ALL ON FUNCTION billing.subscriptions_due() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION billing.subscriptions_due() TO app_billing;

-- Credit reversal for refunds: removes up to n unspent credits of one grant, never below zero.
CREATE FUNCTION billing.reverse_grant(p_grant uuid, p_amount integer, p_memo text) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE take integer;
BEGIN
  SELECT least(remaining, p_amount) INTO take FROM billing.credit_grant WHERE id = p_grant FOR UPDATE;
  IF take IS NULL OR take <= 0 THEN RETURN 0; END IF;
  UPDATE billing.credit_grant SET remaining = remaining - take WHERE id = p_grant;
  INSERT INTO billing.ledger_entry(workspace_id, kind, amount, grant_id, memo)
  SELECT workspace_id, 'adjust', -take, id, p_memo FROM billing.credit_grant WHERE id = p_grant;
  RETURN take;
END $$;
GRANT EXECUTE ON FUNCTION billing.reverse_grant(uuid, integer, text) TO app_billing;

RESET ROLE;
