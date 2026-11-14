-- 0020 Internal admin dashboard / CRM and first-party product analytics. Append-only.
--
-- app_admin has no table privileges at all. It can only call the SECURITY DEFINER functions
-- below, which return aggregates and the minimum fields an operator needs (never workspace
-- content, prompts, password hashes, tokens or keys). The web app switches to app_admin only
-- after the server has checked the signed-in user against ADMIN_EMAILS; nothing grants admin
-- automatically, and every admin read and action is written to audit.events.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_admin') THEN
    CREATE ROLE app_admin NOLOGIN NOBYPASSRLS;
  END IF;
END $$;
GRANT app_admin TO app_login;

SET ROLE aitherly_owner;

-- ── First-party product events. No cookies, no device identifiers, no IP addresses.
-- Signed-in events carry the user id; anonymous page views carry nothing that identifies a person.
CREATE TABLE infra.product_event (
  id           bigserial PRIMARY KEY,
  at           timestamptz NOT NULL DEFAULT now(),
  name         text NOT NULL CHECK (name ~ '^[a-z][a-z0-9_.]{1,47}$'),
  path         text CHECK (path IS NULL OR length(path) <= 200),
  referrer     text CHECK (referrer IS NULL OR length(referrer) <= 120),
  user_id      uuid,
  workspace_id uuid,
  props        jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (octet_length(props::text) <= 1024)
);
CREATE INDEX product_event_at_idx ON infra.product_event(at DESC);
CREATE INDEX product_event_name_at_idx ON infra.product_event(name, at DESC);
ALTER TABLE infra.product_event ENABLE ROW LEVEL SECURITY;
-- No policies: written only through infra.track_event, read only through admin functions.

CREATE FUNCTION infra.track_event(p_name text, p_path text, p_referrer text, p_user uuid, p_workspace uuid, p_props jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
  INSERT INTO infra.product_event(name, path, referrer, user_id, workspace_id, props)
  VALUES (p_name, left(p_path, 200), left(p_referrer, 120), p_user, p_workspace, coalesce(p_props, '{}'::jsonb))
$$;
REVOKE ALL ON FUNCTION infra.track_event(text, text, text, uuid, uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION infra.track_event(text, text, text, uuid, uuid, jsonb) TO app_core, app_auth, app_billing, app_runtime;
-- Schema usage only (no table privileges) so these roles can call the function above.
GRANT USAGE ON SCHEMA infra TO app_core, app_auth, app_billing, app_runtime;

-- Analytics retention: raw events older than 13 months are deleted by the worker.
CREATE FUNCTION infra.prune_product_events() RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
  WITH d AS (DELETE FROM infra.product_event WHERE at < now() - interval '13 months' RETURNING 1) SELECT count(*)::int FROM d
$$;
REVOKE ALL ON FUNCTION infra.prune_product_events() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION infra.prune_product_events() TO app_core;

-- ── Admin read models.
CREATE FUNCTION core.admin_overview() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra AS $$
  SELECT jsonb_build_object(
    'users', (SELECT count(*) FROM core."user" WHERE NOT is_demo AND purged_at IS NULL),
    'users_7d', (SELECT count(*) FROM core."user" WHERE NOT is_demo AND created_at > now() - interval '7 days'),
    'users_verified', (SELECT count(*) FROM core."user" WHERE NOT is_demo AND email_verified_at IS NOT NULL AND purged_at IS NULL),
    'deletion_pending', (SELECT count(*) FROM core."user" WHERE deletion_requested_at IS NOT NULL AND purged_at IS NULL),
    'workspaces', (SELECT count(*) FROM core.workspace),
    'paid_subscriptions', (SELECT count(*) FROM billing.subscription WHERE status IN ('active','non_renewing','past_due') AND provider <> 'mock'),
    'past_due', (SELECT count(*) FROM billing.subscription WHERE status = 'past_due'),
    'credits_charged_30d', (SELECT coalesce(sum(credits), 0) FROM infra.usage_event WHERE at > now() - interval '30 days'),
    'ai_cost_usd_micros_30d', (SELECT coalesce(sum(cost_usd_micros), 0) FROM infra.usage_event WHERE at > now() - interval '30 days'),
    'ai_calls_30d', (SELECT count(*) FROM infra.usage_event WHERE at > now() - interval '30 days' AND NOT mock),
    'contact_new', (SELECT count(*) FROM core.contact_message WHERE status = 'new'),
    'payments_30d', (SELECT jsonb_build_object('count', count(*), 'amount_minor', coalesce(sum(amount_minor), 0)) FROM billing.payment WHERE status = 'success' AND created_at > now() - interval '30 days')
  )
$$;

CREATE FUNCTION core.admin_users(p_query text, p_limit int, p_offset int)
RETURNS TABLE (id uuid, email text, display_name text, created_at timestamptz, verified boolean, is_demo boolean, deletion_requested boolean,
  workspaces int, plans text, last_seen timestamptz, tour_status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing AS $$
  SELECT u.id, u.email, u.display_name, u.created_at, u.email_verified_at IS NOT NULL, u.is_demo, u.deletion_requested_at IS NOT NULL,
    (SELECT count(*)::int FROM core.membership m WHERE m.user_id = u.id),
    (SELECT string_agg(DISTINCT p.name, ', ') FROM core.membership m JOIN core.workspace w ON w.id = m.workspace_id JOIN billing.plan p ON p.key = w.plan_key WHERE m.user_id = u.id),
    (SELECT max(s.last_seen_at) FROM core.session s WHERE s.user_id = u.id),
    u.tour_status
  FROM core."user" u
  WHERE u.purged_at IS NULL AND (p_query IS NULL OR p_query = '' OR u.email ILIKE '%' || p_query || '%' OR u.display_name ILIKE '%' || p_query || '%')
  ORDER BY u.created_at DESC LIMIT least(p_limit, 200) OFFSET greatest(p_offset, 0)
$$;

CREATE FUNCTION core.admin_workspaces(p_limit int)
RETURNS TABLE (id uuid, name text, slug text, plan text, created_at timestamptz, members int, ventures int, credits_30d bigint, ai_cost_usd_micros_30d bigint, subscription text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, billing, infra AS $$
  SELECT w.id, w.name, w.slug, p.name, w.created_at,
    (SELECT count(*)::int FROM core.membership m WHERE m.workspace_id = w.id),
    (SELECT count(*)::int FROM core.project pr WHERE pr.workspace_id = w.id),
    (SELECT coalesce(sum(credits), 0) FROM infra.usage_event e WHERE e.workspace_id = w.id AND e.at > now() - interval '30 days'),
    (SELECT coalesce(sum(cost_usd_micros), 0) FROM infra.usage_event e WHERE e.workspace_id = w.id AND e.at > now() - interval '30 days'),
    (SELECT s.status FROM billing.subscription s WHERE s.workspace_id = w.id)
  FROM core.workspace w LEFT JOIN billing.plan p ON p.key = w.plan_key
  ORDER BY w.created_at DESC LIMIT least(p_limit, 500)
$$;

-- Contribution inputs by feature and model: credits charged and provider cost (platform key only).
CREATE FUNCTION core.admin_margin(p_days int)
RETURNS TABLE (feature text, model text, calls bigint, credits bigint, cost_usd_micros bigint, tokens_in bigint, tokens_out bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
  SELECT coalesce(feature, 'unknown'), model, count(*), coalesce(sum(credits), 0), coalesce(sum(cost_usd_micros), 0), coalesce(sum(tokens_in), 0), coalesce(sum(tokens_out), 0)
  FROM infra.usage_event
  WHERE at > now() - make_interval(days => p_days) AND key_source = 'platform' AND NOT mock
  GROUP BY 1, 2 ORDER BY 6 DESC
$$;

CREATE FUNCTION core.admin_contact_messages(p_status text, p_limit int)
RETURNS TABLE (id uuid, created_at timestamptz, name text, email text, company text, topic text, message text, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  SELECT id, created_at, name, email, company, topic, message, status FROM core.contact_message
  WHERE p_status IS NULL OR status = p_status ORDER BY created_at DESC LIMIT least(p_limit, 500)
$$;

CREATE FUNCTION core.admin_set_contact_status(p_id uuid, p_status text, p_admin uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  IF p_status NOT IN ('new','read','archived') THEN RETURN false; END IF;
  UPDATE core.contact_message SET status = p_status WHERE id = p_id;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO audit.events(action, actor_kind, actor_id, target_kind, target_id, data)
  VALUES ('admin.contact_status', 'user', p_admin::text, 'contact_message', p_id::text, jsonb_build_object('status', p_status));
  RETURN true;
END $$;

CREATE FUNCTION core.admin_analytics(p_days int) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core, infra, billing AS $$
  SELECT jsonb_build_object(
    'events', (SELECT coalesce(jsonb_object_agg(name, n), '{}'::jsonb) FROM (SELECT name, count(*) n FROM infra.product_event WHERE at > now() - make_interval(days => p_days) GROUP BY name) e),
    'top_pages', (SELECT coalesce(jsonb_agg(jsonb_build_object('path', path, 'views', n) ORDER BY n DESC), '[]'::jsonb) FROM (
      SELECT path, count(*) n FROM infra.product_event WHERE name = 'page_view' AND at > now() - make_interval(days => p_days) GROUP BY path ORDER BY n DESC LIMIT 15) p),
    'daily', (SELECT coalesce(jsonb_agg(jsonb_build_object('day', d, 'views', v, 'signups', s) ORDER BY d), '[]'::jsonb) FROM (
      SELECT date_trunc('day', at)::date d, count(*) FILTER (WHERE name = 'page_view') v, count(*) FILTER (WHERE name = 'signup_completed') s
      FROM infra.product_event WHERE at > now() - make_interval(days => p_days) GROUP BY 1) x),
    'funnel', jsonb_build_object(
      'signed_up', (SELECT count(*) FROM core."user" WHERE NOT is_demo AND created_at > now() - make_interval(days => p_days)),
      'verified', (SELECT count(*) FROM core."user" WHERE NOT is_demo AND email_verified_at IS NOT NULL AND created_at > now() - make_interval(days => p_days)),
      'onboarded', (SELECT count(DISTINCT m.user_id) FROM core.membership m JOIN core.workspace w ON w.id = m.workspace_id JOIN core."user" u ON u.id = m.user_id
                    WHERE NOT u.is_demo AND w.onboarded_at IS NOT NULL AND u.created_at > now() - make_interval(days => p_days)),
      'first_run', (SELECT count(DISTINCT r.started_by) FROM runtime.run r JOIN core."user" u ON u.id = r.started_by WHERE NOT u.is_demo AND u.created_at > now() - make_interval(days => p_days)),
      'paid', (SELECT count(DISTINCT s.workspace_id) FROM billing.subscription s JOIN core.workspace w ON w.id = s.workspace_id
               WHERE s.provider <> 'mock' AND s.status IN ('active','non_renewing','past_due') AND w.created_at > now() - make_interval(days => p_days))
    ))
$$;

CREATE FUNCTION core.admin_audit(p_limit int)
RETURNS TABLE (at timestamptz, action text, actor_kind text, actor_id text, target_kind text, target_id text, workspace_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, audit AS $$
  SELECT at, action, actor_kind, actor_id, target_kind, target_id, workspace_id FROM audit.events
  WHERE action LIKE 'admin.%' OR action IN ('account.purged','auth.deletion_requested','billing.subscription_cancelled','member.joined')
  ORDER BY at DESC LIMIT least(p_limit, 500)
$$;

-- Records an admin page view or action (who, what), for accountability.
CREATE FUNCTION core.admin_log(p_admin uuid, p_action text, p_target text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, audit AS $$
  INSERT INTO audit.events(action, actor_kind, actor_id, target_kind, target_id) VALUES ('admin.' || left(p_action, 40), 'user', p_admin::text, 'admin', left(p_target, 120))
$$;

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['core.admin_overview()', 'core.admin_users(text, int, int)', 'core.admin_workspaces(int)', 'core.admin_margin(int)',
    'core.admin_contact_messages(text, int)', 'core.admin_set_contact_status(uuid, text, uuid)', 'core.admin_analytics(int)', 'core.admin_audit(int)', 'core.admin_log(uuid, text, text)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO app_admin', f);
  END LOOP;
END $$;
GRANT USAGE ON SCHEMA core TO app_admin;

RESET ROLE;
