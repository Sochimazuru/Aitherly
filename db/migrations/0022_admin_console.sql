-- 0022 Admin console: business intelligence, operations and audited administrative actions. Append-only.
--
-- Same model as 0020: app_admin owns no table privileges. Everything goes through the SECURITY
-- DEFINER functions below, which return aggregates and the operator fields an admin needs. They never
-- return passwords, session tokens, secrets, prompts, run inputs/outputs or document bodies.
-- Every mutating function writes audit.events itself, so the trail cannot be skipped by a caller.

SET ROLE aitherly_owner;

-- ── Account suspension (additive). A suspended account cannot resolve a session anywhere.
ALTER TABLE core."user" ADD COLUMN suspended_at timestamptz, ADD COLUMN suspended_reason text;

CREATE OR REPLACE FUNCTION core.resolve_session(p_token_hash text)
RETURNS TABLE (user_id uuid, email text, display_name text, title text, is_demo boolean, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  SELECT u.id, u.email, u.display_name, u.title, u.is_demo, s.expires_at
  FROM core.session s JOIN core."user" u ON u.id = s.user_id
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now() AND u.suspended_at IS NULL
$$;

-- ── Alert thresholds the owner can tune. Evaluated on read against live aggregates.
CREATE TABLE core.admin_alert_rule (
  key         text PRIMARY KEY,
  label       text NOT NULL,
  threshold   numeric NOT NULL,
  unit        text NOT NULL,
  enabled     boolean NOT NULL DEFAULT true,
  updated_by  uuid,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO core.admin_alert_rule(key, label, threshold, unit) VALUES
  ('payment_failure_rate', 'Payment failure rate (7 days)', 25, 'percent'),
  ('webhook_unprocessed', 'Unprocessed payment webhooks older than 15 minutes', 1, 'count'),
  ('agent_failure_rate', 'Agent run failure rate (24 hours)', 20, 'percent'),
  ('queue_backlog', 'Jobs waiting longer than 10 minutes', 5, 'count'),
  ('ai_budget_used', 'Monthly AI budget used', 80, 'percent'),
  ('ai_cost_daily', 'AI cost in the last 24 hours', 25, 'usd'),
  ('renewal_failures', 'Subscriptions past due', 1, 'count'),
  ('signup_decline', 'Sign-up decline versus previous 7 days', 50, 'percent'),
  ('email_failures', 'Failed emails (24 hours)', 1, 'count');
-- Global console setting, no tenant data: RLS on with no policies, so only the definer functions below touch it.
ALTER TABLE core.admin_alert_rule ENABLE ROW LEVEL SECURITY;

-- ── Shared period aggregates (used for the period and the previous equivalent period).
CREATE FUNCTION core.admin_kpis(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra, runtime AS $$
  WITH real_users AS (SELECT id, created_at FROM core."user" WHERE NOT is_demo AND purged_at IS NULL),
  activity AS (
    SELECT r.started_by AS user_id, r.created_at AS at FROM runtime.run r WHERE r.started_by IS NOT NULL AND r.created_at >= p_from AND r.created_at < p_to
    UNION ALL SELECT e.user_id, e.at FROM infra.product_event e WHERE e.user_id IS NOT NULL AND e.at >= p_from AND e.at < p_to
    UNION ALL SELECT s.user_id, coalesce(s.last_seen_at, s.created_at) FROM core.session s WHERE coalesce(s.last_seen_at, s.created_at) >= p_from AND coalesce(s.last_seen_at, s.created_at) < p_to
  ),
  active AS (SELECT DISTINCT a.user_id FROM activity a JOIN real_users u ON u.id = a.user_id),
  pay AS (SELECT * FROM billing.payment WHERE status = 'success' AND mode = (SELECT coalesce((SELECT mode FROM billing.payment_environment), 'test')) AND coalesce(paid_at, created_at) >= p_from AND coalesce(paid_at, created_at) < p_to),
  runs AS (SELECT * FROM runtime.run WHERE created_at >= p_from AND created_at < p_to)
  SELECT jsonb_build_object(
    'new_users', (SELECT count(*) FROM real_users WHERE created_at >= p_from AND created_at < p_to),
    'active_users', (SELECT count(*) FROM active),
    'returning_users', (SELECT count(*) FROM active a JOIN real_users u ON u.id = a.user_id WHERE u.created_at < p_from),
    'revenue_usd_cents', (SELECT coalesce(sum(CASE WHEN price_currency = 'USD' THEN price_amount_minor END), 0) FROM pay),
    'revenue_by_currency', (SELECT coalesce(jsonb_object_agg(currency, amt), '{}'::jsonb) FROM (SELECT currency, sum(amount_minor) amt FROM pay GROUP BY currency) c),
    'payments', (SELECT count(*) FROM pay),
    'paying_workspaces', (SELECT count(DISTINCT workspace_id) FROM pay),
    'new_subscriptions', (SELECT count(*) FROM pay WHERE kind = 'subscription'),
    'renewals', (SELECT count(*) FROM pay WHERE kind = 'renewal'),
    'topups', (SELECT count(*) FROM pay WHERE kind = 'topup'),
    'refunds_minor', (SELECT coalesce(sum(amount_minor), 0) FROM billing.refund WHERE status = 'processed' AND created_at >= p_from AND created_at < p_to),
    'cancellations', (SELECT count(*) FROM billing.subscription WHERE provider <> 'mock' AND cancelled_at >= p_from AND cancelled_at < p_to),
    'projects_created', (SELECT count(*) FROM core.project p JOIN core.workspace w ON w.id = p.workspace_id WHERE p.created_at >= p_from AND p.created_at < p_to),
    'active_workspaces', (SELECT count(DISTINCT workspace_id) FROM runs),
    'runs', (SELECT count(*) FROM runs),
    'runs_succeeded', (SELECT count(*) FROM runs WHERE status = 'succeeded'),
    'runs_failed', (SELECT count(*) FROM runs WHERE status = 'failed'),
    'founder_runs', (SELECT count(*) FROM runs WHERE agent_key LIKE 'founder.%'),
    'design_runs', (SELECT count(*) FROM runs WHERE agent_key LIKE 'design.%'),
    'agent_runs', (SELECT count(*) FROM runs WHERE agent_key LIKE 'agents.%'),
    'growth_runs', (SELECT count(*) FROM runs WHERE agent_key LIKE 'growth.%'),
    'repeat_users', (SELECT count(*) FROM (SELECT started_by FROM runs WHERE started_by IS NOT NULL GROUP BY started_by HAVING count(DISTINCT date_trunc('day', created_at)) >= 2) x),
    'ai_cost_usd_micros', (SELECT coalesce(sum(cost_usd_micros), 0) FROM infra.usage_event WHERE at >= p_from AND at < p_to AND NOT mock),
    'credits_consumed', (SELECT coalesce(-sum(amount), 0) FROM billing.ledger_entry WHERE kind = 'debit' AND at >= p_from AND at < p_to)
  )
$$;

-- Executive overview: the period, the previous equivalent period, point-in-time state and daily series.
CREATE FUNCTION core.admin_exec(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra, runtime AS $$
  WITH real_users AS (SELECT id, created_at FROM core."user" WHERE NOT is_demo AND purged_at IS NULL),
  act AS (
    SELECT started_by AS user_id, created_at AS at FROM runtime.run WHERE started_by IS NOT NULL AND created_at > now() - interval '30 days'
    UNION ALL SELECT user_id, at FROM infra.product_event WHERE user_id IS NOT NULL AND at > now() - interval '30 days'
    UNION ALL SELECT user_id, coalesce(last_seen_at, created_at) FROM core.session WHERE coalesce(last_seen_at, created_at) > now() - interval '30 days'
  ),
  act_real AS (SELECT a.* FROM act a JOIN real_users u ON u.id = a.user_id),
  days AS (SELECT generate_series(date_trunc('day', p_from), date_trunc('day', p_to - interval '1 second'), interval '1 day')::date AS d)
  SELECT jsonb_build_object(
    'period', core.admin_kpis(p_from, p_to),
    'previous', core.admin_kpis(p_from - (p_to - p_from), p_from),
    'payment_mode', (SELECT coalesce((SELECT mode FROM billing.payment_environment), 'unset')),
    'state', jsonb_build_object(
      'users', (SELECT count(*) FROM real_users),
      'dau', (SELECT count(DISTINCT user_id) FROM act_real WHERE at > now() - interval '1 day'),
      'wau', (SELECT count(DISTINCT user_id) FROM act_real WHERE at > now() - interval '7 days'),
      'mau', (SELECT count(DISTINCT user_id) FROM act_real),
      'active_subscriptions', (SELECT count(*) FROM billing.subscription WHERE provider <> 'mock' AND status IN ('active','non_renewing')),
      'past_due', (SELECT count(*) FROM billing.subscription WHERE provider <> 'mock' AND status = 'past_due'),
      'mrr_usd_cents', (SELECT coalesce(sum(p.price_cents), 0) FROM billing.subscription s JOIN billing.plan p ON p.key = s.plan_key WHERE s.provider <> 'mock' AND s.status IN ('active','non_renewing','past_due')),
      'users_by_plan', (SELECT coalesce(jsonb_object_agg(plan, n), '{}'::jsonb) FROM (
         SELECT coalesce(p.name, 'No workspace') plan, count(DISTINCT u.id) n FROM real_users u
         LEFT JOIN core.membership m ON m.user_id = u.id LEFT JOIN core.workspace w ON w.id = m.workspace_id AND w.kind = 'personal' LEFT JOIN billing.plan p ON p.key = w.plan_key
         GROUP BY 1) x)
    ),
    'series', (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'day', d,
        'signups', (SELECT count(*) FROM real_users WHERE created_at::date = d),
        'revenue_usd_cents', (SELECT coalesce(sum(price_amount_minor), 0) FROM billing.payment WHERE status = 'success' AND price_currency = 'USD' AND mode = (SELECT coalesce((SELECT mode FROM billing.payment_environment), 'test')) AND coalesce(paid_at, created_at)::date = d),
        'runs', (SELECT count(*) FROM runtime.run WHERE created_at::date = d),
        'runs_failed', (SELECT count(*) FROM runtime.run WHERE created_at::date = d AND status = 'failed'),
        'ai_cost_usd_micros', (SELECT coalesce(sum(cost_usd_micros), 0) FROM infra.usage_event WHERE at::date = d AND NOT mock)
      ) ORDER BY d), '[]'::jsonb) FROM days WHERE (SELECT count(*) FROM days) <= 400)
  )
$$;

-- ── Users and customers.
CREATE FUNCTION core.admin_user_list(p_query text, p_status text, p_plan text, p_from timestamptz, p_to timestamptz, p_sort text, p_limit int, p_offset int)
RETURNS TABLE (id uuid, email text, display_name text, created_at timestamptz, verified boolean, is_demo boolean, suspended boolean, deletion_requested boolean,
  workspaces int, plans text, credits_available bigint, last_seen timestamptz, runs_total bigint, last_payment_status text, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, runtime AS $$
  WITH base AS (
    SELECT u.*,
      (SELECT count(*)::int FROM core.membership m WHERE m.user_id = u.id) AS ws_count,
      (SELECT string_agg(DISTINCT p.name, ', ') FROM core.membership m JOIN core.workspace w ON w.id = m.workspace_id JOIN billing.plan p ON p.key = w.plan_key WHERE m.user_id = u.id) AS plan_names,
      (SELECT coalesce(sum(b.available), 0) FROM core.membership m JOIN billing.v_balance b ON b.workspace_id = m.workspace_id WHERE m.user_id = u.id AND m.role = 'owner') AS avail,
      (SELECT max(coalesce(s.last_seen_at, s.created_at)) FROM core.session s WHERE s.user_id = u.id) AS seen,
      (SELECT count(*) FROM runtime.run r WHERE r.started_by = u.id) AS run_n,
      (SELECT pa.status FROM billing.payment pa WHERE pa.created_by = u.id ORDER BY pa.created_at DESC LIMIT 1) AS pay_status
    FROM core."user" u
    WHERE u.purged_at IS NULL
      AND (p_query IS NULL OR p_query = '' OR u.email ILIKE '%' || p_query || '%' OR u.display_name ILIKE '%' || p_query || '%' OR u.id::text = p_query)
      AND (p_from IS NULL OR u.created_at >= p_from) AND (p_to IS NULL OR u.created_at < p_to)
      AND (p_status IS NULL OR p_status = '' OR (p_status = 'active' AND u.suspended_at IS NULL AND NOT u.is_demo AND u.deletion_requested_at IS NULL)
           OR (p_status = 'suspended' AND u.suspended_at IS NOT NULL) OR (p_status = 'unverified' AND u.email_verified_at IS NULL)
           OR (p_status = 'demo' AND u.is_demo) OR (p_status = 'deleting' AND u.deletion_requested_at IS NOT NULL))
  )
  SELECT id, email, display_name, created_at, email_verified_at IS NOT NULL, is_demo, suspended_at IS NOT NULL, deletion_requested_at IS NOT NULL,
    ws_count, plan_names, avail, seen, run_n, pay_status, count(*) OVER ()
  FROM base
  WHERE p_plan IS NULL OR p_plan = '' OR plan_names ILIKE '%' || p_plan || '%'
  ORDER BY
    CASE WHEN p_sort = 'email' THEN email END ASC,
    CASE WHEN p_sort = 'last_seen' THEN seen END DESC NULLS LAST,
    CASE WHEN p_sort = 'runs' THEN run_n END DESC,
    CASE WHEN p_sort = 'credits' THEN avail END DESC,
    created_at DESC
  LIMIT least(greatest(p_limit, 1), 500) OFFSET greatest(p_offset, 0)
$$;

CREATE FUNCTION core.admin_user_detail(p_user uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra, runtime, audit AS $$
  WITH ws AS (SELECT m.workspace_id, m.role FROM core.membership m WHERE m.user_id = p_user)
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM core."user" WHERE id = p_user) THEN NULL ELSE jsonb_build_object(
    'account', (SELECT jsonb_build_object('id', u.id, 'email', u.email, 'display_name', u.display_name, 'title', u.title, 'created_at', u.created_at,
        'verified_at', u.email_verified_at, 'is_demo', u.is_demo, 'suspended_at', u.suspended_at, 'suspended_reason', u.suspended_reason,
        'deletion_requested_at', u.deletion_requested_at, 'sign_in_methods', (SELECT coalesce(jsonb_agg(DISTINCT i.provider), '[]'::jsonb) FROM core.identity i WHERE i.user_id = u.id),
        'has_password', EXISTS (SELECT 1 FROM core.password_credential pc WHERE pc.user_id = u.id),
        'last_seen', (SELECT max(coalesce(s.last_seen_at, s.created_at)) FROM core.session s WHERE s.user_id = u.id),
        'active_sessions', (SELECT count(*) FROM core.session s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > now()))
      FROM core."user" u WHERE u.id = p_user),
    'workspaces', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'kind', w.kind, 'role', ws.role, 'plan', p.name, 'created_at', w.created_at,
        'members', (SELECT count(*) FROM core.membership mm WHERE mm.workspace_id = w.id),
        'subscription', (SELECT jsonb_build_object('status', s.status, 'provider', s.provider, 'mode', s.mode, 'period_end', s.period_end, 'next_payment_at', s.next_payment_at, 'cancelled_at', s.cancelled_at)
                         FROM billing.subscription s WHERE s.workspace_id = w.id),
        'balance', (SELECT jsonb_build_object('remaining', b.remaining, 'held', b.held, 'available', b.available) FROM billing.v_balance b WHERE b.workspace_id = w.id))
        ORDER BY w.created_at), '[]'::jsonb)
      FROM ws JOIN core.workspace w ON w.id = ws.workspace_id LEFT JOIN billing.plan p ON p.key = w.plan_key),
    'payments', (SELECT coalesce(jsonb_agg(jsonb_build_object('reference', pa.reference, 'kind', pa.kind, 'plan_key', pa.plan_key, 'topup_key', pa.topup_key, 'status', pa.status, 'mode', pa.mode,
        'amount_minor', pa.amount_minor, 'currency', pa.currency, 'channel', pa.channel, 'created_at', pa.created_at, 'verified_at', pa.verified_at, 'refunded_minor', pa.refunded_minor) ORDER BY pa.created_at DESC), '[]'::jsonb)
      FROM billing.payment pa WHERE pa.workspace_id IN (SELECT workspace_id FROM ws)),
    'ledger', (SELECT coalesce(jsonb_agg(x ORDER BY (x->>'at') DESC), '[]'::jsonb) FROM (
        SELECT jsonb_build_object('at', l.at, 'workspace_id', l.workspace_id, 'kind', l.kind, 'amount', l.amount, 'memo', l.memo, 'bucket', g.bucket) x
        FROM billing.ledger_entry l LEFT JOIN billing.credit_grant g ON g.id = l.grant_id
        WHERE l.workspace_id IN (SELECT workspace_id FROM ws) ORDER BY l.at DESC LIMIT 100) y),
    'ai_usage', (SELECT coalesce(jsonb_agg(jsonb_build_object('feature', feature, 'calls', n, 'credits', c, 'cost_usd_micros', cost)), '[]'::jsonb) FROM (
        SELECT coalesce(feature, 'unknown') feature, count(*) n, coalesce(sum(credits), 0) c, coalesce(sum(cost_usd_micros), 0) cost
        FROM infra.usage_event WHERE user_id = p_user OR (user_id IS NULL AND workspace_id IN (SELECT workspace_id FROM ws WHERE role = 'owner')) GROUP BY 1 ORDER BY 4 DESC) z),
    'projects', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'name', pr.name, 'stage', pr.stage, 'archived', pr.archived, 'created_at', pr.created_at) ORDER BY pr.created_at DESC), '[]'::jsonb)
      FROM core.project pr WHERE pr.workspace_id IN (SELECT workspace_id FROM ws)),
    'runs', (SELECT coalesce(jsonb_agg(r ORDER BY (r->>'created_at') DESC), '[]'::jsonb) FROM (
        SELECT jsonb_build_object('id', id, 'agent_key', agent_key, 'status', status, 'credits_consumed', credits_consumed, 'created_at', created_at, 'finished_at', finished_at) r
        FROM runtime.run WHERE started_by = p_user ORDER BY created_at DESC LIMIT 50) q),
    'events', (SELECT coalesce(jsonb_agg(e ORDER BY (e->>'at') DESC), '[]'::jsonb) FROM (
        SELECT jsonb_build_object('at', at, 'action', action, 'actor_kind', actor_kind, 'target_kind', target_kind) e FROM audit.events
        WHERE (actor_id = p_user::text OR target_id = p_user::text) ORDER BY at DESC LIMIT 60) v)
  ) END
$$;

CREATE FUNCTION core.admin_set_suspended(p_user uuid, p_suspend boolean, p_reason text, p_admin uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core, audit AS $$
BEGIN
  IF p_user = p_admin THEN RETURN false; END IF;
  IF p_suspend THEN
    UPDATE core."user" SET suspended_at = now(), suspended_reason = left(p_reason, 300) WHERE id = p_user AND suspended_at IS NULL;
    IF NOT FOUND THEN RETURN false; END IF;
    UPDATE core.session SET revoked_at = now() WHERE user_id = p_user AND revoked_at IS NULL;
  ELSE
    UPDATE core."user" SET suspended_at = NULL, suspended_reason = NULL WHERE id = p_user AND suspended_at IS NOT NULL;
    IF NOT FOUND THEN RETURN false; END IF;
  END IF;
  INSERT INTO audit.events(action, actor_kind, actor_id, target_kind, target_id, data)
  VALUES (CASE WHEN p_suspend THEN 'admin.user_suspended' ELSE 'admin.user_restored' END, 'user', p_admin::text, 'user', p_user::text, jsonb_build_object('reason', left(p_reason, 300)));
  RETURN true;
END $$;

-- Credit adjustment through the ledger. Positive: a promo grant (idempotent per request key).
-- Negative: removes unspent credits from live grants (soonest-expiring first), never below what is held.
CREATE FUNCTION core.admin_adjust_credits(p_workspace uuid, p_amount int, p_reason text, p_admin uuid, p_key text) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core, billing, audit AS $$
DECLARE gid uuid; avail int; left_to int; g record; take int; applied int := 0;
BEGIN
  IF p_amount = 0 OR abs(p_amount) > 100000 OR coalesce(trim(p_reason), '') = '' THEN RAISE EXCEPTION 'invalid adjustment'; END IF;
  IF NOT EXISTS (SELECT 1 FROM core.workspace WHERE id = p_workspace) THEN RAISE EXCEPTION 'unknown workspace'; END IF;
  INSERT INTO billing.credit_balance(workspace_id) VALUES (p_workspace) ON CONFLICT (workspace_id) DO NOTHING;
  IF p_amount > 0 THEN
    INSERT INTO billing.credit_grant(workspace_id, bucket, amount, remaining, expires_at, source, source_ref)
    VALUES (p_workspace, 'promo', p_amount, p_amount, NULL, 'admin', p_key)
    ON CONFLICT (workspace_id, source, source_ref) WHERE source_ref IS NOT NULL DO NOTHING RETURNING id INTO gid;
    IF gid IS NULL THEN RETURN 0; END IF;
    INSERT INTO billing.ledger_entry(workspace_id, kind, amount, grant_id, memo) VALUES (p_workspace, 'grant', p_amount, gid, 'Admin adjustment: ' || left(p_reason, 200));
    applied := p_amount;
  ELSE
    IF EXISTS (SELECT 1 FROM audit.events WHERE action = 'admin.credits_adjusted' AND data->>'key' = p_key) THEN RETURN 0; END IF;
    PERFORM 1 FROM billing.credit_balance WHERE workspace_id = p_workspace FOR UPDATE;
    SELECT available INTO avail FROM billing.v_balance WHERE workspace_id = p_workspace;
    left_to := least(-p_amount, greatest(coalesce(avail, 0), 0));
    FOR g IN SELECT id, remaining FROM billing.credit_grant WHERE workspace_id = p_workspace AND remaining > 0 AND (expires_at IS NULL OR expires_at > now())
             ORDER BY expires_at NULLS LAST, created_at FOR UPDATE LOOP
      EXIT WHEN left_to <= 0;
      take := least(g.remaining, left_to);
      UPDATE billing.credit_grant SET remaining = remaining - take WHERE id = g.id;
      INSERT INTO billing.ledger_entry(workspace_id, kind, amount, grant_id, memo) VALUES (p_workspace, 'adjust', -take, g.id, 'Admin adjustment: ' || left(p_reason, 200));
      left_to := left_to - take; applied := applied - take;
    END LOOP;
  END IF;
  INSERT INTO audit.events(workspace_id, action, actor_kind, actor_id, target_kind, target_id, data)
  VALUES (p_workspace, 'admin.credits_adjusted', 'user', p_admin::text, 'workspace', p_workspace::text,
          jsonb_build_object('requested', p_amount, 'applied', applied, 'reason', left(p_reason, 200), 'key', p_key));
  RETURN applied;
END $$;

-- ── Payments, webhooks and subscriptions.
CREATE FUNCTION core.admin_payment_metrics(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
  WITH p AS (SELECT * FROM billing.payment WHERE created_at >= p_from AND created_at < p_to),
  ok AS (SELECT * FROM p WHERE status = 'success'),
  ev AS (SELECT * FROM billing.provider_event WHERE received_at >= p_from AND received_at < p_to)
  SELECT jsonb_build_object(
    'mode', (SELECT coalesce((SELECT mode FROM billing.payment_environment), 'unset')),
    'by_status', (SELECT coalesce(jsonb_object_agg(status, n), '{}'::jsonb) FROM (SELECT status, count(*) n FROM p GROUP BY status) s),
    'by_mode', (SELECT coalesce(jsonb_object_agg(mode, n), '{}'::jsonb) FROM (SELECT mode, count(*) n FROM p GROUP BY mode) s),
    'initialised', (SELECT count(*) FROM p),
    'verified', (SELECT count(*) FROM p WHERE verified_at IS NOT NULL),
    'gross_by_currency', (SELECT coalesce(jsonb_object_agg(currency || ':' || mode, amt), '{}'::jsonb) FROM (SELECT currency, mode, sum(amount_minor) amt FROM ok GROUP BY 1, 2) c),
    'fees_by_currency', (SELECT coalesce(jsonb_object_agg(currency || ':' || mode, amt), '{}'::jsonb) FROM (SELECT currency, mode, sum(coalesce(fees_minor, 0)) amt FROM ok GROUP BY 1, 2) c),
    'gross_usd_cents', (SELECT coalesce(sum(price_amount_minor) FILTER (WHERE price_currency = 'USD'), 0) FROM ok),
    'refunds', (SELECT jsonb_build_object('count', count(*), 'by_status', coalesce(jsonb_object_agg(status, n), '{}'::jsonb)) FROM (SELECT status, count(*) n FROM billing.refund WHERE created_at >= p_from AND created_at < p_to GROUP BY status) r),
    'refunded_minor', (SELECT coalesce(jsonb_object_agg(currency, amt), '{}'::jsonb) FROM (SELECT pa.currency, sum(r.amount_minor) amt FROM billing.refund r JOIN billing.payment pa ON pa.id = r.payment_id WHERE r.status = 'processed' AND r.created_at >= p_from AND r.created_at < p_to GROUP BY 1) c),
    'by_plan', (SELECT coalesce(jsonb_agg(jsonb_build_object('item', item, 'count', n, 'usd_cents', usd)), '[]'::jsonb) FROM (
       SELECT coalesce(plan_key, topup_key, kind) item, count(*) n, coalesce(sum(price_amount_minor) FILTER (WHERE price_currency = 'USD'), 0) usd FROM ok GROUP BY 1 ORDER BY 3 DESC) x),
    'by_channel', (SELECT coalesce(jsonb_object_agg(coalesce(channel, 'unknown'), n), '{}'::jsonb) FROM (SELECT channel, count(*) n FROM ok GROUP BY 1) x),
    'failure_reasons', (SELECT coalesce(jsonb_agg(jsonb_build_object('reason', r, 'count', n) ORDER BY n DESC), '[]'::jsonb) FROM (SELECT coalesce(failure_reason, status) r, count(*) n FROM p WHERE status IN ('failed','abandoned') GROUP BY 1 LIMIT 10) x),
    'webhooks', jsonb_build_object(
      'received', (SELECT count(*) FROM ev),
      'processed', (SELECT count(*) FROM ev WHERE processed_at IS NOT NULL),
      'unprocessed', (SELECT count(*) FROM billing.provider_event WHERE processed_at IS NULL),
      'stale_unprocessed', (SELECT count(*) FROM billing.provider_event WHERE processed_at IS NULL AND received_at < now() - interval '15 minutes'),
      'by_type', (SELECT coalesce(jsonb_object_agg(type, n), '{}'::jsonb) FROM (SELECT type, count(*) n FROM ev GROUP BY type) t),
      'by_outcome', (SELECT coalesce(jsonb_object_agg(coalesce(outcome, 'pending'), n), '{}'::jsonb) FROM (SELECT outcome, count(*) n FROM ev GROUP BY outcome) o)),
    'discrepancies', jsonb_build_object(
      'success_unverified', (SELECT count(*) FROM billing.payment WHERE status = 'success' AND verified_at IS NULL),
      'success_without_grant', (SELECT count(*) FROM billing.payment pa WHERE pa.status = 'success'
          AND NOT EXISTS (SELECT 1 FROM billing.credit_grant g WHERE g.workspace_id = pa.workspace_id AND g.source_ref = pa.reference)),
      'pending_over_24h', (SELECT count(*) FROM billing.payment WHERE status = 'initialized' AND created_at < now() - interval '24 hours')),
    'series', (SELECT coalesce(jsonb_agg(jsonb_build_object('day', d, 'success', s, 'failed', f, 'usd_cents', u) ORDER BY d), '[]'::jsonb) FROM (
       SELECT created_at::date d, count(*) FILTER (WHERE status = 'success') s, count(*) FILTER (WHERE status IN ('failed','abandoned')) f,
              coalesce(sum(price_amount_minor) FILTER (WHERE status = 'success' AND price_currency = 'USD'), 0) u FROM p GROUP BY 1) x)
  )
$$;

CREATE FUNCTION core.admin_payment_list(p_from timestamptz, p_to timestamptz, p_status text, p_query text, p_limit int, p_offset int)
RETURNS TABLE (reference text, workspace_id uuid, workspace_name text, customer_email text, kind text, item text, amount_minor bigint, currency text,
  price_amount_minor bigint, price_currency text, channel text, provider text, mode text, status text, verified boolean, refunded_minor bigint, created_at timestamptz, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing AS $$
  SELECT pa.reference, pa.workspace_id, w.name, pa.customer_email, pa.kind, coalesce(pa.plan_key, pa.topup_key), pa.amount_minor, pa.currency,
    pa.price_amount_minor, pa.price_currency, pa.channel, pa.provider, pa.mode, pa.status, pa.verified_at IS NOT NULL, pa.refunded_minor, pa.created_at, count(*) OVER ()
  FROM billing.payment pa LEFT JOIN core.workspace w ON w.id = pa.workspace_id
  WHERE pa.created_at >= p_from AND pa.created_at < p_to AND (p_status IS NULL OR p_status = '' OR pa.status = p_status)
    AND (p_query IS NULL OR p_query = '' OR pa.reference ILIKE '%' || p_query || '%' OR pa.customer_email ILIKE '%' || p_query || '%' OR w.name ILIKE '%' || p_query || '%')
  ORDER BY pa.created_at DESC LIMIT least(greatest(p_limit, 1), 500) OFFSET greatest(p_offset, 0)
$$;

-- One payment with its verification trail: refunds and the webhook events that named its reference (type/outcome only).
CREATE FUNCTION core.admin_payment_detail(p_reference text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, audit AS $$
  SELECT CASE WHEN pa.id IS NULL THEN NULL ELSE jsonb_build_object(
    'payment', to_jsonb(pa) - 'created_by',
    'workspace', (SELECT jsonb_build_object('id', w.id, 'name', w.name) FROM core.workspace w WHERE w.id = pa.workspace_id),
    'refunds', (SELECT coalesce(jsonb_agg(jsonb_build_object('amount_minor', r.amount_minor, 'status', r.status, 'credits_reversed', r.credits_reversed, 'reason', r.reason, 'created_at', r.created_at, 'processed_at', r.processed_at)), '[]'::jsonb) FROM billing.refund r WHERE r.payment_id = pa.id),
    'webhooks', (SELECT coalesce(jsonb_agg(jsonb_build_object('event_id', e.event_id, 'type', e.type, 'received_at', e.received_at, 'processed_at', e.processed_at, 'outcome', e.outcome) ORDER BY e.received_at), '[]'::jsonb)
                 FROM billing.provider_event e WHERE e.payload->'data'->>'reference' = pa.reference),
    'grant', (SELECT jsonb_build_object('amount', g.amount, 'remaining', g.remaining, 'bucket', g.bucket, 'created_at', g.created_at) FROM billing.credit_grant g WHERE g.workspace_id = pa.workspace_id AND g.source_ref = pa.reference LIMIT 1),
    'audit', (SELECT coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'action', a.action, 'actor_kind', a.actor_kind) ORDER BY a.at), '[]'::jsonb) FROM audit.events a WHERE a.target_id = pa.reference OR a.data->>'reference' = pa.reference)
  ) END FROM (SELECT * FROM billing.payment WHERE reference = p_reference) pa RIGHT JOIN (SELECT 1) one ON true
$$;

CREATE FUNCTION core.admin_webhook_list(p_outcome text, p_limit int, p_offset int)
RETURNS TABLE (provider text, event_id text, type text, mode text, received_at timestamptz, processed_at timestamptz, outcome text, reference text, workspace_name text, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing AS $$
  SELECT e.provider, e.event_id, e.type, e.mode, e.received_at, e.processed_at, e.outcome, e.payload->'data'->>'reference', w.name, count(*) OVER ()
  FROM billing.provider_event e LEFT JOIN core.workspace w ON w.id = e.workspace_id
  WHERE p_outcome IS NULL OR p_outcome = '' OR (p_outcome = 'unprocessed' AND e.processed_at IS NULL) OR e.outcome = p_outcome
  ORDER BY e.received_at DESC LIMIT least(greatest(p_limit, 1), 500) OFFSET greatest(p_offset, 0)
$$;

CREATE FUNCTION core.admin_subscription_list(p_status text, p_limit int)
RETURNS TABLE (workspace_id uuid, workspace_name text, owner_email text, plan text, price_cents int, status text, provider text, mode text,
  period_start date, period_end date, next_payment_at timestamptz, grace_until timestamptz, cancelled_at timestamptz, updated_at timestamptz,
  failed_payments bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing AS $$
  SELECT s.workspace_id, w.name,
    (SELECT u.email FROM core.membership m JOIN core."user" u ON u.id = m.user_id WHERE m.workspace_id = s.workspace_id AND m.role = 'owner' LIMIT 1),
    p.name, p.price_cents, s.status, s.provider, s.mode, s.period_start, s.period_end, s.next_payment_at, s.grace_until, s.cancelled_at, s.updated_at,
    (SELECT count(*) FROM billing.payment pa WHERE pa.workspace_id = s.workspace_id AND pa.status IN ('failed','abandoned'))
  FROM billing.subscription s JOIN core.workspace w ON w.id = s.workspace_id LEFT JOIN billing.plan p ON p.key = s.plan_key
  WHERE p_status IS NULL OR p_status = '' OR s.status = p_status
  ORDER BY s.updated_at DESC LIMIT least(greatest(p_limit, 1), 1000)
$$;

-- Plan changes from successful subscription payments: compares each one with the workspace's previous paid plan.
CREATE FUNCTION core.admin_plan_changes(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
  WITH s AS (
    SELECT pa.workspace_id, pa.created_at, pl.price_cents,
      lag(pl.price_cents) OVER (PARTITION BY pa.workspace_id ORDER BY pa.created_at) prev
    FROM billing.payment pa JOIN billing.plan pl ON pl.key = pa.plan_key
    WHERE pa.status = 'success' AND pa.kind IN ('subscription','renewal'))
  SELECT jsonb_build_object(
    'new', count(*) FILTER (WHERE prev IS NULL),
    'upgrades', count(*) FILTER (WHERE prev IS NOT NULL AND price_cents > prev),
    'downgrades', count(*) FILTER (WHERE prev IS NOT NULL AND price_cents < prev),
    'expansion_usd_cents', coalesce(sum(price_cents - prev) FILTER (WHERE prev IS NOT NULL AND price_cents > prev), 0),
    'contraction_usd_cents', coalesce(sum(prev - price_cents) FILTER (WHERE prev IS NOT NULL AND price_cents < prev), 0))
  FROM s WHERE created_at >= p_from AND created_at < p_to
$$;

-- ── Credits.
CREATE FUNCTION core.admin_credits(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra, runtime AS $$
  WITH l AS (SELECT l.*, g.bucket, g.source FROM billing.ledger_entry l LEFT JOIN billing.credit_grant g ON g.id = l.grant_id WHERE l.at >= p_from AND l.at < p_to)
  SELECT jsonb_build_object(
    'issued_by_bucket', (SELECT coalesce(jsonb_object_agg(coalesce(bucket, 'other'), n), '{}'::jsonb) FROM (SELECT bucket, sum(amount) n FROM l WHERE kind = 'grant' GROUP BY 1) x),
    'consumed', (SELECT coalesce(-sum(amount), 0) FROM l WHERE kind = 'debit'),
    'expired', (SELECT coalesce(-sum(amount), 0) FROM l WHERE kind = 'expire'),
    'adjusted', (SELECT coalesce(sum(amount), 0) FROM l WHERE kind = 'adjust'),
    'admin_granted', (SELECT coalesce(sum(amount), 0) FROM l WHERE kind = 'grant' AND source = 'admin'),
    'remaining', (SELECT coalesce(sum(remaining), 0) FROM billing.v_balance),
    'held', (SELECT coalesce(sum(held), 0) FROM billing.credit_balance),
    'by_plan', (SELECT coalesce(jsonb_object_agg(coalesce(p.name, 'none'), n), '{}'::jsonb) FROM (
        SELECT w.plan_key, -sum(l.amount) n FROM l JOIN core.workspace w ON w.id = l.workspace_id WHERE l.kind = 'debit' GROUP BY 1) x LEFT JOIN billing.plan p ON p.key = x.plan_key),
    'by_feature', (SELECT coalesce(jsonb_agg(jsonb_build_object('feature', f, 'credits', c) ORDER BY c DESC), '[]'::jsonb) FROM (
        SELECT coalesce(feature, 'unknown') f, sum(credits) c FROM infra.usage_event WHERE at >= p_from AND at < p_to GROUP BY 1) x),
    'monthly', (SELECT coalesce(jsonb_agg(jsonb_build_object('month', m, 'consumed', c, 'issued', i) ORDER BY m), '[]'::jsonb) FROM (
        SELECT date_trunc('month', at)::date m, coalesce(-sum(amount) FILTER (WHERE kind = 'debit'), 0) c, coalesce(sum(amount) FILTER (WHERE kind = 'grant'), 0) i
        FROM billing.ledger_entry WHERE at > now() - interval '12 months' GROUP BY 1) x),
    'top_consumers', (SELECT coalesce(jsonb_agg(jsonb_build_object('workspace_id', id, 'name', name, 'plan', plan, 'monthly_credits', mc, 'consumed', c, 'available', av) ORDER BY c DESC), '[]'::jsonb) FROM (
        SELECT w.id, w.name, p.name plan, p.monthly_credits mc, -sum(l.amount) c, (SELECT b.available FROM billing.v_balance b WHERE b.workspace_id = w.id) av
        FROM l JOIN core.workspace w ON w.id = l.workspace_id LEFT JOIN billing.plan p ON p.key = w.plan_key WHERE l.kind = 'debit' GROUP BY 1, 2, 3, 4 ORDER BY 5 DESC LIMIT 15) x),
    'reservations', (SELECT coalesce(jsonb_object_agg(status || ':' || coalesce(close_reason, '-'), n), '{}'::jsonb) FROM (
        SELECT status, close_reason, count(*) n FROM billing.reservation WHERE created_at >= p_from AND created_at < p_to GROUP BY 1, 2) x),
    'failed_runs_released', (SELECT count(*) FROM runtime.run r JOIN billing.reservation rv ON rv.id = r.reservation_id WHERE r.status = 'failed' AND r.created_at >= p_from AND r.created_at < p_to AND coalesce(rv.amount_settled, 0) = 0),
    'failed_runs_charged', (SELECT count(*) FROM runtime.run WHERE status = 'failed' AND credits_consumed > 0 AND created_at >= p_from AND created_at < p_to),
    'adjustments', (SELECT coalesce(jsonb_agg(jsonb_build_object('at', at, 'workspace_id', workspace_id, 'kind', kind, 'amount', amount, 'memo', memo) ORDER BY at DESC), '[]'::jsonb) FROM (
        SELECT * FROM l WHERE kind = 'adjust' OR source = 'admin' ORDER BY at DESC LIMIT 30) x)
  )
$$;

-- ── AI operations and unit economics.
CREATE FUNCTION core.admin_ai(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra, runtime AS $$
  WITH u AS (SELECT e.*, r.agent_key FROM infra.usage_event e LEFT JOIN runtime.run r ON r.id = e.run_id WHERE e.at >= p_from AND e.at < p_to),
  st AS (SELECT * FROM runtime.run_step WHERE started_at >= p_from AND started_at < p_to AND kind = 'model')
  SELECT jsonb_build_object(
    'totals', (SELECT jsonb_build_object('calls', count(*), 'mock_calls', count(*) FILTER (WHERE mock), 'tokens_in', coalesce(sum(tokens_in), 0), 'tokens_out', coalesce(sum(tokens_out), 0),
        'cost_usd_micros', coalesce(sum(cost_usd_micros) FILTER (WHERE NOT mock), 0),
        'cost_provider_reported', coalesce(sum(cost_usd_micros) FILTER (WHERE cost_source = 'provider' AND NOT mock), 0),
        'cost_estimated', coalesce(sum(cost_usd_micros) FILTER (WHERE cost_source = 'price_table' AND NOT mock), 0),
        'calls_without_cost', count(*) FILTER (WHERE (cost_source IS NULL OR cost_source = 'none') AND NOT mock),
        'byok_calls', count(*) FILTER (WHERE key_source = 'byok'), 'runs', count(DISTINCT run_id)) FROM u),
    'by_model', (SELECT coalesce(jsonb_agg(jsonb_build_object('provider', provider, 'served_provider', sp, 'model', model, 'calls', n, 'tokens_in', ti, 'tokens_out', tt, 'cost_usd_micros', c, 'mock', mk) ORDER BY c DESC, n DESC), '[]'::jsonb) FROM (
        SELECT provider, max(served_provider) sp, model, count(*) n, sum(tokens_in) ti, sum(tokens_out) tt, coalesce(sum(cost_usd_micros), 0) c, bool_and(mock) mk FROM u GROUP BY provider, model) x),
    'by_feature', (SELECT coalesce(jsonb_agg(jsonb_build_object('feature', f, 'calls', n, 'credits', cr, 'cost_usd_micros', c) ORDER BY c DESC), '[]'::jsonb) FROM (
        SELECT coalesce(feature, 'unknown') f, count(*) n, sum(credits) cr, coalesce(sum(cost_usd_micros) FILTER (WHERE NOT mock), 0) c FROM u GROUP BY 1) x),
    'by_agent', (SELECT coalesce(jsonb_agg(jsonb_build_object('agent_key', a, 'calls', n, 'runs', rn, 'cost_usd_micros', c) ORDER BY c DESC), '[]'::jsonb) FROM (
        SELECT coalesce(agent_key, 'direct') a, count(*) n, count(DISTINCT run_id) rn, coalesce(sum(cost_usd_micros) FILTER (WHERE NOT mock), 0) c FROM u GROUP BY 1) x),
    'by_workspace', (SELECT coalesce(jsonb_agg(jsonb_build_object('workspace_id', id, 'name', name, 'plan', plan, 'calls', n, 'cost_usd_micros', c) ORDER BY c DESC), '[]'::jsonb) FROM (
        SELECT w.id, w.name, p.name plan, count(*) n, coalesce(sum(u.cost_usd_micros) FILTER (WHERE NOT u.mock), 0) c
        FROM u JOIN core.workspace w ON w.id = u.workspace_id LEFT JOIN billing.plan p ON p.key = w.plan_key GROUP BY 1, 2, 3 ORDER BY 5 DESC LIMIT 15) x),
    'steps', (SELECT jsonb_build_object('total', count(*), 'failed', count(*) FILTER (WHERE status = 'failed'),
        'avg_ms', round(avg(extract(epoch FROM finished_at - started_at) * 1000) FILTER (WHERE finished_at IS NOT NULL)),
        'by_provider', coalesce((SELECT jsonb_object_agg(coalesce(provider, 'unknown'), jsonb_build_object('total', n, 'failed', f, 'avg_ms', ms)) FROM (
            SELECT provider, count(*) n, count(*) FILTER (WHERE status = 'failed') f, round(avg(extract(epoch FROM finished_at - started_at) * 1000) FILTER (WHERE finished_at IS NOT NULL)) ms FROM st GROUP BY 1) y), '{}'::jsonb)) FROM st),
    'rate_limited_runs', (SELECT count(*) FROM runtime.run WHERE created_at >= p_from AND created_at < p_to AND error->>'code' IN ('rate_limited','provider_rate_limited')),
    'budget', (SELECT to_jsonb(b) FROM infra.ai_budget_month b WHERE b.month = date_trunc('month', now())::date),
    'series', (SELECT coalesce(jsonb_agg(jsonb_build_object('day', d, 'calls', n, 'cost_usd_micros', c) ORDER BY d), '[]'::jsonb) FROM (
        SELECT at::date d, count(*) n, coalesce(sum(cost_usd_micros) FILTER (WHERE NOT mock), 0) c FROM u GROUP BY 1) x),
    'succeeded_runs', (SELECT count(*) FROM runtime.run WHERE status = 'succeeded' AND created_at >= p_from AND created_at < p_to),
    'paying_workspaces', (SELECT count(*) FROM billing.subscription WHERE provider <> 'mock' AND status IN ('active','non_renewing','past_due')),
    'active_workspaces', (SELECT count(DISTINCT workspace_id) FROM runtime.run WHERE created_at >= p_from AND created_at < p_to),
    'byok_workspaces', (SELECT count(*) FROM core.ai_provider_setting WHERE status = 'active'),
    'model_prices', (SELECT coalesce(jsonb_agg(jsonb_build_object('provider', provider, 'model', model, 'input', input_usd_per_mtok, 'output', output_usd_per_mtok, 'from', effective_from, 'source', source) ORDER BY provider, model), '[]'::jsonb)
        FROM (SELECT DISTINCT ON (provider, model) * FROM infra.model_price ORDER BY provider, model, effective_from DESC) mp)
  )
$$;

-- ── Agents and runs (metadata only: no inputs, outputs, prompts or tool arguments).
CREATE FUNCTION core.admin_agents(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra, runtime, jobs AS $$
  WITH r AS (SELECT * FROM runtime.run WHERE created_at >= p_from AND created_at < p_to)
  SELECT jsonb_build_object(
    'totals', (SELECT jsonb_build_object('runs', count(*), 'queued', count(*) FILTER (WHERE status = 'queued'), 'running', count(*) FILTER (WHERE status = 'running'),
        'succeeded', count(*) FILTER (WHERE status = 'succeeded'), 'failed', count(*) FILTER (WHERE status = 'failed'), 'cancelled', count(*) FILTER (WHERE status = 'cancelled'),
        'waiting_approval', count(*) FILTER (WHERE status = 'waiting_approval'), 'waiting_input', count(*) FILTER (WHERE status = 'waiting_input'),
        'retries', count(*) FILTER (WHERE retry_of IS NOT NULL OR attempt > 1),
        'avg_ms', round(avg(extract(epoch FROM finished_at - coalesce(started_at, created_at)) * 1000) FILTER (WHERE finished_at IS NOT NULL)),
        'credits', coalesce(sum(credits_consumed), 0)) FROM r),
    'by_agent', (SELECT coalesce(jsonb_agg(x ORDER BY (x->>'runs')::int DESC), '[]'::jsonb) FROM (
        SELECT jsonb_build_object('agent_key', r.agent_key, 'runs', count(*), 'succeeded', count(*) FILTER (WHERE r.status = 'succeeded'), 'failed', count(*) FILTER (WHERE r.status = 'failed'),
          'cancelled', count(*) FILTER (WHERE r.status = 'cancelled'), 'retries', count(*) FILTER (WHERE r.retry_of IS NOT NULL OR r.attempt > 1),
          'avg_ms', round(avg(extract(epoch FROM r.finished_at - coalesce(r.started_at, r.created_at)) * 1000) FILTER (WHERE r.finished_at IS NOT NULL)),
          'credits', coalesce(sum(r.credits_consumed), 0),
          'cost_usd_micros', (SELECT coalesce(sum(e.cost_usd_micros), 0) FROM infra.usage_event e JOIN runtime.run rr ON rr.id = e.run_id WHERE rr.agent_key = r.agent_key AND rr.created_at >= p_from AND rr.created_at < p_to AND NOT e.mock),
          'last_run', max(r.created_at)) x
        FROM r GROUP BY r.agent_key) y),
    'by_plan', (SELECT coalesce(jsonb_object_agg(coalesce(p.name, 'none'), n), '{}'::jsonb) FROM (SELECT w.plan_key, count(*) n FROM r JOIN core.workspace w ON w.id = r.workspace_id GROUP BY 1) x LEFT JOIN billing.plan p ON p.key = x.plan_key),
    'errors', (SELECT coalesce(jsonb_agg(jsonb_build_object('code', c, 'count', n) ORDER BY n DESC), '[]'::jsonb) FROM (
        SELECT coalesce(error->>'code', 'unknown') c, count(*) n FROM r WHERE status = 'failed' GROUP BY 1 LIMIT 12) x),
    'queue', (SELECT jsonb_build_object('waiting', count(*) FILTER (WHERE status = 'ready' AND run_at <= now()),
        'scheduled', count(*) FILTER (WHERE status = 'ready' AND run_at > now()), 'running', count(*) FILTER (WHERE status = 'active'),
        'oldest_wait_s', round(extract(epoch FROM now() - min(run_at) FILTER (WHERE status = 'ready' AND run_at <= now())))) FROM jobs.job),
    'registry', (SELECT coalesce(jsonb_agg(jsonb_build_object('key', key, 'version', version, 'module', module, 'display_name', display_name, 'deployed_at', deployed_at) ORDER BY key), '[]'::jsonb)
        FROM (SELECT DISTINCT ON (key) * FROM runtime.agent_version ORDER BY key, version DESC) av),
    'tasks', (SELECT jsonb_build_object('created', count(*), 'done', count(*) FILTER (WHERE status = 'done')) FROM agents.task WHERE created_at >= p_from AND created_at < p_to),
    'handoffs', (SELECT jsonb_build_object('suggested', count(*), 'accepted', count(*) FILTER (WHERE status = 'accepted')) FROM agents.handoff_suggestion WHERE created_at >= p_from AND created_at < p_to),
    'approvals', (SELECT coalesce(jsonb_object_agg(status, n), '{}'::jsonb) FROM (SELECT status, count(*) n FROM runtime.approval WHERE created_at >= p_from AND created_at < p_to GROUP BY 1) x)
  )
$$;

CREATE FUNCTION core.admin_run_list(p_from timestamptz, p_to timestamptz, p_status text, p_agent text, p_limit int, p_offset int)
RETURNS TABLE (id uuid, agent_key text, status text, workspace_id uuid, workspace_name text, started_by_email text, attempt int, credits_consumed int,
  error_code text, created_at timestamptz, finished_at timestamptz, duration_ms bigint, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, runtime AS $$
  SELECT r.id, r.agent_key, r.status, r.workspace_id, w.name, u.email, r.attempt, r.credits_consumed, r.error->>'code', r.created_at, r.finished_at,
    (extract(epoch FROM r.finished_at - coalesce(r.started_at, r.created_at)) * 1000)::bigint, count(*) OVER ()
  FROM runtime.run r LEFT JOIN core.workspace w ON w.id = r.workspace_id LEFT JOIN core."user" u ON u.id = r.started_by
  WHERE r.created_at >= p_from AND r.created_at < p_to AND (p_status IS NULL OR p_status = '' OR r.status = p_status) AND (p_agent IS NULL OR p_agent = '' OR r.agent_key = p_agent)
  ORDER BY r.created_at DESC LIMIT least(greatest(p_limit, 1), 500) OFFSET greatest(p_offset, 0)
$$;

CREATE FUNCTION core.admin_run_detail(p_run uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, infra, runtime AS $$
  SELECT CASE WHEN r.id IS NULL THEN NULL ELSE jsonb_build_object(
    'run', jsonb_build_object('id', r.id, 'agent_key', r.agent_key, 'agent_version', r.agent_version, 'status', r.status, 'workspace_id', r.workspace_id,
        'workspace_name', (SELECT name FROM core.workspace WHERE id = r.workspace_id), 'started_via', r.started_via, 'attempt', r.attempt, 'retry_of', r.retry_of,
        'parent_run_id', r.parent_run_id, 'key_source', r.key_source, 'credits_held', r.credits_held, 'credits_consumed', r.credits_consumed, 'usable_output', r.usable_output,
        'error_code', r.error->>'code', 'error_category', r.error->>'category', 'created_at', r.created_at, 'started_at', r.started_at, 'finished_at', r.finished_at, 'cancel_requested', r.cancel_requested),
    'steps', (SELECT coalesce(jsonb_agg(jsonb_build_object('seq', seq, 'name', name, 'kind', kind, 'status', status, 'provider', provider, 'key_source', key_source,
        'tokens_in', tokens_in, 'tokens_out', tokens_out, 'credits', credits, 'started_at', started_at, 'finished_at', finished_at) ORDER BY seq), '[]'::jsonb) FROM runtime.run_step WHERE run_id = r.id),
    'tools', (SELECT coalesce(jsonb_agg(jsonb_build_object('tool_key', tool_key, 'status', status, 'step_seq', step_seq, 'created_at', created_at, 'finished_at', finished_at) ORDER BY created_at), '[]'::jsonb) FROM runtime.tool_call WHERE run_id = r.id),
    'approvals', (SELECT coalesce(jsonb_agg(jsonb_build_object('tool_key', tool_key, 'status', status, 'created_at', created_at, 'decided_at', decided_at) ORDER BY created_at), '[]'::jsonb) FROM runtime.approval WHERE run_id = r.id),
    'usage', (SELECT coalesce(jsonb_agg(jsonb_build_object('provider', provider, 'served_provider', served_provider, 'model', model, 'tokens_in', tokens_in, 'tokens_out', tokens_out,
        'cost_usd_micros', cost_usd_micros, 'cost_source', cost_source, 'mock', mock, 'at', at) ORDER BY at), '[]'::jsonb) FROM infra.usage_event WHERE run_id = r.id),
    'events', (SELECT coalesce(jsonb_object_agg(type, n), '{}'::jsonb) FROM (SELECT type, count(*) n FROM runtime.run_event WHERE run_id = r.id GROUP BY type) e),
    'retries', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status, 'created_at', created_at) ORDER BY created_at), '[]'::jsonb) FROM runtime.run WHERE retry_of = r.id)
  ) END FROM (SELECT * FROM runtime.run WHERE id = p_run) r RIGHT JOIN (SELECT 1) one ON true
$$;

-- ── Product modules (counts only).
CREATE FUNCTION core.admin_modules(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, runtime, founder, design, agents, growth, infra AS $$
  WITH r AS (SELECT * FROM runtime.run WHERE created_at >= p_from AND created_at < p_to)
  SELECT jsonb_build_object(
    'founder', jsonb_build_object(
      'projects', (SELECT count(*) FROM core.project WHERE created_at >= p_from AND created_at < p_to),
      'projects_total', (SELECT count(*) FROM core.project),
      'runs_by_agent', (SELECT coalesce(jsonb_object_agg(agent_key, n), '{}'::jsonb) FROM (SELECT agent_key, count(*) n FROM r WHERE agent_key LIKE 'founder.%' GROUP BY 1) x),
      'validations_completed', (SELECT count(*) FROM r WHERE agent_key = 'founder.validation' AND status = 'succeeded'),
      'analyses', (SELECT coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) FROM (SELECT kind, count(*) n FROM founder.analysis WHERE created_at >= p_from AND created_at < p_to GROUP BY 1) x),
      'board_reviews', (SELECT count(DISTINCT run_id) FROM founder.board_review WHERE created_at >= p_from AND created_at < p_to),
      'buyer_panels', (SELECT count(*) FROM founder.pricing_study WHERE created_at >= p_from AND created_at < p_to),
      'competitors', (SELECT count(*) FROM founder.competitor WHERE created_at >= p_from AND created_at < p_to),
      'numbers_versions', (SELECT count(*) FROM founder.numbers WHERE created_at >= p_from AND created_at < p_to),
      'plans', (SELECT count(*) FROM founder.plan WHERE created_at >= p_from AND created_at < p_to),
      'returning_workspaces', (SELECT count(*) FROM (SELECT workspace_id FROM r WHERE agent_key LIKE 'founder.%' GROUP BY 1 HAVING count(DISTINCT created_at::date) >= 2) x)),
    'design', jsonb_build_object(
      'spaces', (SELECT count(*) FROM design.design_space WHERE created_at >= p_from AND created_at < p_to),
      'screens', (SELECT count(*) FROM design.screen WHERE created_at >= p_from AND created_at < p_to),
      'versions_by_source', (SELECT coalesce(jsonb_object_agg(coalesce(source, 'unknown'), n), '{}'::jsonb) FROM (SELECT source, count(*) n FROM design.screen_version WHERE created_at >= p_from AND created_at < p_to GROUP BY 1) x),
      'edits', (SELECT count(*) FROM design.screen_op WHERE created_at >= p_from AND created_at < p_to),
      'design_systems_updated', (SELECT count(*) FROM design.design_system WHERE updated_at >= p_from AND updated_at < p_to),
      'exports', (SELECT count(*) FROM design.export WHERE created_at >= p_from AND created_at < p_to),
      'failed_runs', (SELECT count(*) FROM r WHERE agent_key LIKE 'design.%' AND status = 'failed'),
      'runs', (SELECT count(*) FROM r WHERE agent_key LIKE 'design.%'),
      'returning_users', (SELECT count(*) FROM (SELECT created_by FROM design.screen_op WHERE created_at >= p_from AND created_at < p_to AND created_by IS NOT NULL GROUP BY 1 HAVING count(DISTINCT created_at::date) >= 2) x)),
    'agents', jsonb_build_object(
      'launches', (SELECT count(*) FROM r WHERE agent_key LIKE 'agents.%'),
      'teams', (SELECT count(*) FROM agents.team WHERE created_at >= p_from AND created_at < p_to),
      'tasks_created', (SELECT count(*) FROM agents.task WHERE created_at >= p_from AND created_at < p_to),
      'tasks_done', (SELECT count(*) FROM agents.task WHERE status = 'done' AND updated_at >= p_from AND updated_at < p_to),
      'approvals_decided', (SELECT count(*) FROM runtime.approval WHERE decided_at >= p_from AND decided_at < p_to),
      'handoffs', (SELECT count(*) FROM agents.handoff_suggestion WHERE created_at >= p_from AND created_at < p_to),
      'handoffs_accepted', (SELECT count(*) FROM agents.handoff_suggestion WHERE status = 'accepted' AND created_at >= p_from AND created_at < p_to),
      'repeat_users', (SELECT count(*) FROM (SELECT started_by FROM r WHERE started_by IS NOT NULL GROUP BY 1 HAVING count(*) >= 2) x),
      'top_agents', (SELECT coalesce(jsonb_agg(jsonb_build_object('agent_key', agent_key, 'runs', n) ORDER BY n DESC), '[]'::jsonb) FROM (SELECT agent_key, count(*) n FROM r GROUP BY 1 ORDER BY 2 DESC LIMIT 8) x)),
    'growth', jsonb_build_object(
      'landing_pages', (SELECT count(*) FROM growth.landing_page WHERE created_at >= p_from AND created_at < p_to),
      'published_artifacts', (SELECT count(*) FROM infra.artifact WHERE published AND updated_at >= p_from AND updated_at < p_to),
      'waitlist_signups', (SELECT count(*) FROM growth.waitlist_entry WHERE created_at >= p_from AND created_at < p_to),
      'form_submissions', (SELECT count(*) FROM infra.form_submission WHERE received_at >= p_from AND received_at < p_to),
      'outreach_drafts', (SELECT count(*) FROM growth.outreach_draft WHERE created_at >= p_from AND created_at < p_to),
      'outreach_marked_sent', (SELECT count(*) FROM growth.outreach_draft WHERE sent_manually_at >= p_from AND sent_manually_at < p_to))
  )
$$;

-- ── Acquisition, activation, retention and conversion from first-party data.
CREATE FUNCTION core.admin_growth(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra, runtime, design AS $$
  WITH nu AS (SELECT id, created_at FROM core."user" WHERE NOT is_demo AND purged_at IS NULL AND created_at >= p_from AND created_at < p_to),
  act AS (
    SELECT started_by AS user_id, created_at AS at FROM runtime.run WHERE started_by IS NOT NULL
    UNION ALL SELECT user_id, at FROM infra.product_event WHERE user_id IS NOT NULL
    UNION ALL SELECT user_id, created_at FROM core.session),
  cohort AS (
    SELECT date_trunc('week', u.created_at)::date wk, u.id, u.created_at FROM core."user" u
    WHERE NOT u.is_demo AND u.purged_at IS NULL AND u.created_at > date_trunc('week', now()) - interval '8 weeks')
  SELECT jsonb_build_object(
    'acquisition', jsonb_build_object(
      'signups', (SELECT count(*) FROM nu),
      'page_views', (SELECT count(*) FROM infra.product_event WHERE name = 'page_view' AND at >= p_from AND at < p_to),
      'referrers', (SELECT coalesce(jsonb_agg(jsonb_build_object('source', s, 'views', n) ORDER BY n DESC), '[]'::jsonb) FROM (
          SELECT coalesce(nullif(substring(referrer from '^https?://([^/]+)'), ''), 'direct') s, count(*) n FROM infra.product_event
          WHERE name = 'page_view' AND at >= p_from AND at < p_to GROUP BY 1 ORDER BY 2 DESC LIMIT 12) x),
      'campaigns', (SELECT coalesce(jsonb_agg(jsonb_build_object('campaign', c, 'events', n) ORDER BY n DESC), '[]'::jsonb) FROM (
          SELECT props->>'utm_source' || coalesce(' / ' || (props->>'utm_campaign'), '') c, count(*) n FROM infra.product_event
          WHERE props ? 'utm_source' AND at >= p_from AND at < p_to GROUP BY 1 ORDER BY 2 DESC LIMIT 12) x),
      'landing_pages', (SELECT coalesce(jsonb_agg(jsonb_build_object('path', path, 'views', n) ORDER BY n DESC), '[]'::jsonb) FROM (
          SELECT path, count(*) n FROM infra.product_event WHERE name = 'page_view' AND at >= p_from AND at < p_to AND (path NOT LIKE '/app%' AND path NOT LIKE '/w/%') GROUP BY 1 ORDER BY 2 DESC LIMIT 12) x)),
    'activation', jsonb_build_object(
      'signed_up', (SELECT count(*) FROM nu),
      'verified', (SELECT count(*) FROM nu JOIN core."user" u USING (id) WHERE u.email_verified_at IS NOT NULL),
      'first_project', (SELECT count(*) FROM nu WHERE EXISTS (SELECT 1 FROM core.project p WHERE p.created_by = nu.id)),
      'first_founder_run', (SELECT count(*) FROM nu WHERE EXISTS (SELECT 1 FROM runtime.run r WHERE r.started_by = nu.id AND r.agent_key LIKE 'founder.%')),
      'first_design', (SELECT count(*) FROM nu WHERE EXISTS (SELECT 1 FROM runtime.run r WHERE r.started_by = nu.id AND r.agent_key LIKE 'design.%')),
      'first_completed_run', (SELECT count(*) FROM nu WHERE EXISTS (SELECT 1 FROM runtime.run r WHERE r.started_by = nu.id AND r.status = 'succeeded')),
      'paid', (SELECT count(*) FROM nu WHERE EXISTS (SELECT 1 FROM core.membership m JOIN billing.subscription s ON s.workspace_id = m.workspace_id
               WHERE m.user_id = nu.id AND m.role = 'owner' AND s.provider <> 'mock' AND s.status IN ('active','non_renewing','past_due')))),
    'retention', jsonb_build_object(
      'd1', (SELECT jsonb_build_object('eligible', count(*), 'returned', count(*) FILTER (WHERE EXISTS (SELECT 1 FROM act a WHERE a.user_id = nu.id AND a.at >= nu.created_at + interval '1 day'))) FROM nu WHERE created_at < now() - interval '1 day'),
      'd7', (SELECT jsonb_build_object('eligible', count(*), 'returned', count(*) FILTER (WHERE EXISTS (SELECT 1 FROM act a WHERE a.user_id = nu.id AND a.at >= nu.created_at + interval '7 days'))) FROM nu WHERE created_at < now() - interval '7 days'),
      'd30', (SELECT jsonb_build_object('eligible', count(*), 'returned', count(*) FILTER (WHERE EXISTS (SELECT 1 FROM act a WHERE a.user_id = nu.id AND a.at >= nu.created_at + interval '30 days'))) FROM nu WHERE created_at < now() - interval '30 days'),
      'cohorts', (SELECT coalesce(jsonb_agg(jsonb_build_object('week', wk, 'users', n, 'weeks', ws) ORDER BY wk), '[]'::jsonb) FROM (
          SELECT c.wk, count(*) n, jsonb_build_array(
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM act a WHERE a.user_id = c.id AND a.at >= c.wk + interval '7 days' AND a.at < c.wk + interval '14 days')),
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM act a WHERE a.user_id = c.id AND a.at >= c.wk + interval '14 days' AND a.at < c.wk + interval '21 days')),
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM act a WHERE a.user_id = c.id AND a.at >= c.wk + interval '21 days' AND a.at < c.wk + interval '28 days')),
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM act a WHERE a.user_id = c.id AND a.at >= c.wk + interval '28 days' AND a.at < c.wk + interval '35 days'))) ws
          FROM cohort c GROUP BY c.wk) x),
      'subscriptions', (SELECT jsonb_build_object('ever_paid', count(*), 'still_active', count(*) FILTER (WHERE status IN ('active','non_renewing','past_due'))) FROM billing.subscription WHERE provider <> 'mock')),
    'engagement', jsonb_build_object(
      'events', (SELECT coalesce(jsonb_object_agg(name, n), '{}'::jsonb) FROM (SELECT name, count(*) n FROM infra.product_event WHERE at >= p_from AND at < p_to AND name <> 'page_view' GROUP BY 1) x),
      'sessions_started', (SELECT count(*) FROM core.session s JOIN core."user" u ON u.id = s.user_id WHERE NOT u.is_demo AND s.created_at >= p_from AND s.created_at < p_to))
  )
$$;

-- ── System health from the database's own view of the platform.
CREATE FUNCTION core.admin_health() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra, runtime, jobs AS $$
  SELECT jsonb_build_object(
    'db_time', now(),
    'jobs', (SELECT coalesce(jsonb_object_agg(status, n), '{}'::jsonb) FROM (SELECT status, count(*) n FROM jobs.job GROUP BY status) x),
    'jobs_waiting_10m', (SELECT count(*) FROM jobs.job WHERE status = 'ready' AND run_at < now() - interval '10 minutes'),
    'jobs_failed_24h', (SELECT coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'count', n, 'last_error', e)), '[]'::jsonb) FROM (
        SELECT kind, count(*) n, left(max(last_error), 160) e FROM jobs.job WHERE status = 'failed' AND coalesce(finished_at, created_at) > now() - interval '24 hours' GROUP BY kind) x),
    'last_job_finished', (SELECT max(finished_at) FROM jobs.job),
    'worker_leases', (SELECT count(DISTINCT locked_by) FROM jobs.job WHERE locked_until > now()),
    'outbox_pending', (SELECT count(*) FROM infra.outbox WHERE dispatched_at IS NULL),
    'outbox_oldest_s', (SELECT round(extract(epoch FROM now() - min(created_at))) FROM infra.outbox WHERE dispatched_at IS NULL),
    'outbox_erroring', (SELECT count(*) FROM infra.outbox WHERE dispatched_at IS NULL AND last_error IS NOT NULL),
    'email', (SELECT coalesce(jsonb_object_agg(status, n), '{}'::jsonb) FROM (SELECT status, count(*) n FROM core.email_outbox WHERE created_at > now() - interval '24 hours' GROUP BY status) x),
    'email_failed_24h', (SELECT count(*) FROM core.email_outbox WHERE status = 'failed' AND created_at > now() - interval '24 hours'),
    'runs_stuck', (SELECT count(*) FROM runtime.run WHERE status = 'running' AND lease_until < now() - interval '5 minutes'),
    'runs_24h', (SELECT jsonb_build_object('total', count(*), 'failed', count(*) FILTER (WHERE status = 'failed')) FROM runtime.run WHERE created_at > now() - interval '24 hours'),
    'model_steps_24h', (SELECT jsonb_build_object('total', count(*), 'failed', count(*) FILTER (WHERE status = 'failed')) FROM runtime.run_step WHERE kind = 'model' AND started_at > now() - interval '24 hours'),
    'last_real_model_call', (SELECT max(at) FROM infra.usage_event WHERE NOT mock),
    'webhooks_stale', (SELECT count(*) FROM billing.provider_event WHERE processed_at IS NULL AND received_at < now() - interval '15 minutes'),
    'last_webhook', (SELECT max(received_at) FROM billing.provider_event),
    'payments_7d', (SELECT jsonb_build_object('total', count(*) FILTER (WHERE status <> 'initialized'), 'failed', count(*) FILTER (WHERE status IN ('failed','abandoned'))) FROM billing.payment WHERE created_at > now() - interval '7 days'),
    'past_due', (SELECT count(*) FROM billing.subscription WHERE provider <> 'mock' AND status = 'past_due'),
    'ai_cost_24h_micros', (SELECT coalesce(sum(cost_usd_micros), 0) FROM infra.usage_event WHERE at > now() - interval '24 hours' AND NOT mock),
    'ai_budget', (SELECT jsonb_build_object('limit_micros', limit_micros, 'spent_micros', spent_micros, 'reserved_micros', reserved_micros) FROM infra.ai_budget_month WHERE month = date_trunc('month', now())::date),
    'signups_7d', (SELECT count(*) FROM core."user" WHERE NOT is_demo AND created_at > now() - interval '7 days'),
    'signups_prev_7d', (SELECT count(*) FROM core."user" WHERE NOT is_demo AND created_at > now() - interval '14 days' AND created_at <= now() - interval '7 days'),
    'storage', jsonb_build_object('artifact_versions', (SELECT count(*) FROM infra.artifact_version), 'db_bytes', pg_database_size(current_database())),
    'alert_rules', (SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY key), '[]'::jsonb) FROM core.admin_alert_rule a)
  )
$$;

CREATE FUNCTION core.admin_set_alert_rule(p_key text, p_threshold numeric, p_enabled boolean, p_admin uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core, audit AS $$
BEGIN
  IF p_threshold < 0 OR p_threshold > 1000000 THEN RETURN false; END IF;
  UPDATE core.admin_alert_rule SET threshold = p_threshold, enabled = p_enabled, updated_by = p_admin, updated_at = now() WHERE key = p_key;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO audit.events(action, actor_kind, actor_id, target_kind, target_id, data)
  VALUES ('admin.alert_rule_changed', 'user', p_admin::text, 'alert_rule', p_key, jsonb_build_object('threshold', p_threshold, 'enabled', p_enabled));
  RETURN true;
END $$;

-- Integrations visible to the database: BYOK provider settings (status only), email providers in use, payment providers seen.
CREATE FUNCTION core.admin_integrations() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing AS $$
  SELECT jsonb_build_object(
    'byok', (SELECT coalesce(jsonb_object_agg(provider || ':' || status, n), '{}'::jsonb) FROM (SELECT provider, status, count(*) n FROM core.ai_provider_setting GROUP BY 1, 2) x),
    'email_providers', (SELECT coalesce(jsonb_object_agg(coalesce(provider, 'none'), jsonb_build_object('sent', s, 'failed', f, 'last', l)), '{}'::jsonb) FROM (
        SELECT provider, count(*) FILTER (WHERE status = 'sent') s, count(*) FILTER (WHERE status = 'failed') f, max(created_at) l FROM core.email_outbox WHERE created_at > now() - interval '30 days' GROUP BY 1) x),
    'payment_providers', (SELECT coalesce(jsonb_object_agg(provider || ':' || mode, jsonb_build_object('payments', n, 'last', l)), '{}'::jsonb) FROM (
        SELECT provider, mode, count(*) n, max(created_at) l FROM billing.payment GROUP BY 1, 2) x),
    'provider_plans', (SELECT count(*) FROM billing.provider_plan),
    'approved_prices', (SELECT count(*) FROM billing.plan_price WHERE status = 'approved'),
    'draft_prices', (SELECT count(*) FROM billing.plan_price WHERE status <> 'approved')
  )
$$;

-- Audit log with filters (append-only table; this only reads).
CREATE FUNCTION core.admin_audit_search(p_action text, p_actor text, p_from timestamptz, p_to timestamptz, p_limit int, p_offset int)
RETURNS TABLE (id bigint, at timestamptz, action text, actor_kind text, actor_id text, actor_email text, target_kind text, target_id text, workspace_id uuid, data jsonb, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, audit AS $$
  SELECT e.id, e.at, e.action, e.actor_kind, e.actor_id, u.email, e.target_kind, e.target_id, e.workspace_id,
    CASE WHEN e.action LIKE 'admin.%' THEN e.data ELSE NULL END, count(*) OVER ()
  FROM audit.events e LEFT JOIN core."user" u ON e.actor_kind = 'user' AND u.id::text = e.actor_id
  WHERE (p_action IS NULL OR p_action = '' OR e.action ILIKE p_action || '%') AND (p_actor IS NULL OR p_actor = '' OR u.email ILIKE '%' || p_actor || '%' OR e.actor_id = p_actor)
    AND (p_from IS NULL OR e.at >= p_from) AND (p_to IS NULL OR e.at < p_to)
  ORDER BY e.at DESC, e.id DESC LIMIT least(greatest(p_limit, 1), 500) OFFSET greatest(p_offset, 0)
$$;

-- Records admin actions with structured context (exports, settings changes).
CREATE FUNCTION core.admin_log_data(p_admin uuid, p_action text, p_target text, p_data jsonb) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, audit AS $$
  INSERT INTO audit.events(action, actor_kind, actor_id, target_kind, target_id, data) VALUES ('admin.' || left(p_action, 40), 'user', p_admin::text, 'admin', left(p_target, 120), p_data)
$$;

-- A signed-in user who is not an administrator tried to open the admin area. Callable by app_auth.
CREATE FUNCTION core.admin_access_denied(p_user uuid, p_path text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, audit AS $$
  INSERT INTO audit.events(action, actor_kind, actor_id, target_kind, target_id) VALUES ('admin.access_denied', 'user', p_user::text, 'admin', left(p_path, 120))
$$;

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['core.admin_kpis(timestamptz, timestamptz)', 'core.admin_exec(timestamptz, timestamptz)',
    'core.admin_user_list(text, text, text, timestamptz, timestamptz, text, int, int)', 'core.admin_user_detail(uuid)', 'core.admin_set_suspended(uuid, boolean, text, uuid)',
    'core.admin_adjust_credits(uuid, int, text, uuid, text)', 'core.admin_payment_metrics(timestamptz, timestamptz)',
    'core.admin_payment_list(timestamptz, timestamptz, text, text, int, int)', 'core.admin_payment_detail(text)', 'core.admin_webhook_list(text, int, int)',
    'core.admin_subscription_list(text, int)', 'core.admin_plan_changes(timestamptz, timestamptz)', 'core.admin_credits(timestamptz, timestamptz)',
    'core.admin_ai(timestamptz, timestamptz)', 'core.admin_agents(timestamptz, timestamptz)', 'core.admin_run_list(timestamptz, timestamptz, text, text, int, int)',
    'core.admin_run_detail(uuid)', 'core.admin_modules(timestamptz, timestamptz)', 'core.admin_growth(timestamptz, timestamptz)', 'core.admin_health()',
    'core.admin_set_alert_rule(text, numeric, boolean, uuid)', 'core.admin_integrations()',
    'core.admin_audit_search(text, text, timestamptz, timestamptz, int, int)', 'core.admin_log_data(uuid, text, text, jsonb)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO app_admin', f);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION core.admin_access_denied(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.admin_access_denied(uuid, text) TO app_auth;
REVOKE ALL ON core.admin_alert_rule FROM PUBLIC;

RESET ROLE;
