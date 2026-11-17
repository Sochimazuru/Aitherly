-- 0024 Payment-mode transition (test → live), auditable and integrity-preserving.
--
-- One database holds one payment mode (billing.payment_environment, 0015). A database that recorded
-- Paystack TEST payments before launch cannot simply be relabelled: this migration adds the only
-- supported way to move it to LIVE, as an explicit owner operation that
--   * never deletes or rewrites payments, provider events, refunds, credit grants or the ledger
--     (every row keeps its own `mode` column, so test history stays identifiable forever);
--   * lets each still-active TEST subscription run to the end of the period it already has
--     (status → non_renewing; the worker sweep then moves it to Starter), so no entitlement is
--     removed early and no test subscription can ever renew under live keys;
--   * records the before/after counts and affected subscriptions in billing.payment_mode_transition.
--
-- Creating the function changes nothing. It is executed only by scripts/supabase-production-migrate.mjs
-- --payment-mode live (production only, after the backup gate and a typed confirmation).
SET ROLE aitherly_owner;

CREATE TABLE billing.payment_mode_transition (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  from_mode             text CHECK (from_mode IN ('test','live')),
  to_mode               text NOT NULL CHECK (to_mode IN ('test','live')),
  reason                text NOT NULL CHECK (length(reason) BETWEEN 3 AND 500),
  test_payments         integer NOT NULL,
  test_payments_success integer NOT NULL,
  test_credit_grants    integer NOT NULL,
  test_subscriptions    jsonb NOT NULL DEFAULT '[]'::jsonb,
  at                    timestamptz NOT NULL DEFAULT now(),
  by_role               text NOT NULL DEFAULT session_user
);
-- Append-only history: readable by the billing role (admin views), writable by nobody but the owner.
GRANT SELECT ON billing.payment_mode_transition TO app_billing;

CREATE FUNCTION billing.transition_payment_mode(p_to text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
DECLARE
  v_from text;
  v_subs jsonb;
  v_payments integer;
  v_success integer;
  v_grants integer;
BEGIN
  IF p_to IS DISTINCT FROM 'live' THEN
    RAISE EXCEPTION 'only the test → live transition is supported';
  END IF;
  LOCK TABLE billing.payment_environment IN EXCLUSIVE MODE;
  SELECT mode INTO v_from FROM billing.payment_environment;
  IF v_from = 'live' THEN
    RETURN jsonb_build_object('changed', false, 'mode', 'live');
  END IF;
  -- Refuse an inconsistent database: live rows under a test (or missing) marker mean something is already wrong.
  IF EXISTS (SELECT 1 FROM billing.payment WHERE mode = 'live') OR EXISTS (SELECT 1 FROM billing.subscription WHERE mode = 'live') THEN
    RAISE EXCEPTION 'database already holds live payment rows under a % marker; investigate before transitioning', coalesce(v_from, 'missing');
  END IF;

  SELECT count(*), count(*) FILTER (WHERE status = 'success') INTO v_payments, v_success FROM billing.payment WHERE mode = 'test';
  SELECT count(*) INTO v_grants FROM billing.credit_grant g
    WHERE g.source LIKE 'paystack:%' AND EXISTS (SELECT 1 FROM billing.payment p WHERE p.reference = g.source_ref AND p.mode = 'test');

  WITH ended AS (
    UPDATE billing.subscription SET status = 'non_renewing', cancelled_at = coalesce(cancelled_at, now()), updated_at = now()
     WHERE mode = 'test' AND status IN ('active','trialing','past_due')
     RETURNING workspace_id, plan_key, provider, period_end
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('workspace_id', workspace_id, 'plan', plan_key, 'provider', provider, 'period_end', period_end)), '[]'::jsonb)
    INTO v_subs FROM ended;

  INSERT INTO billing.payment_environment(singleton, mode, set_at) VALUES (true, 'live', now())
    ON CONFLICT (singleton) DO UPDATE SET mode = 'live', set_at = now();
  INSERT INTO billing.payment_mode_transition(from_mode, to_mode, reason, test_payments, test_payments_success, test_credit_grants, test_subscriptions)
    VALUES (v_from, 'live', p_reason, v_payments, v_success, v_grants, v_subs);

  RETURN jsonb_build_object('changed', true, 'from', v_from, 'mode', 'live', 'test_payments', v_payments,
    'test_payments_success', v_success, 'test_credit_grants', v_grants, 'test_subscriptions_ending', jsonb_array_length(v_subs));
END $$;
REVOKE ALL ON FUNCTION billing.transition_payment_mode(text, text) FROM PUBLIC;

RESET ROLE;
