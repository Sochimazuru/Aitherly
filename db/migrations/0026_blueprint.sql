-- 0026 Aitherly Blueprint: video analysis jobs, blueprints, the LLM-call ledger, blueprint credits and naira pricing.
--
-- Reuses what exists: identity (core.user), accounts (core.workspace; an academy is a team workspace), membership,
-- payments (billing.payment with provider verification, webhooks and idempotency). New tenant tables carry
-- workspace_id with the standard forced RLS policy. Cross-tenant reads (the shared library, the dedupe cache, the
-- worker's job claim, the abuse queue) go through narrow SECURITY DEFINER functions or system tables without tenant data.
--
-- Pricing: the new catalogue is naira-native (billing.plan / billing.topup gain `currency` and `active`).
-- Old USD items are deactivated for new purchases; existing subscriptions keep running until they end.
SET ROLE aitherly_owner;

CREATE SCHEMA IF NOT EXISTS blueprint;

-- ── Catalogue: currency-aware items, blueprint credits and allowances ─────────────────────────────────────────────
ALTER TABLE billing.plan ADD COLUMN currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$');
ALTER TABLE billing.plan ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE billing.plan ADD COLUMN blueprint_monthly integer NOT NULL DEFAULT 0 CHECK (blueprint_monthly >= 0);
ALTER TABLE billing.topup ADD COLUMN currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$');
ALTER TABLE billing.topup ADD COLUMN active boolean NOT NULL DEFAULT true;
ALTER TABLE billing.topup ADD COLUMN kind text NOT NULL DEFAULT 'ai_credits' CHECK (kind IN ('ai_credits','blueprint_credits'));
COMMENT ON COLUMN billing.plan.price_cents IS 'Price in minor units of billing.plan.currency (kobo for NGN, cents for USD).';
COMMENT ON COLUMN billing.topup.price_cents IS 'Price in minor units of billing.topup.currency (kobo for NGN, cents for USD).';

-- Free tier ("Breakdown") is the existing Starter plan: 2 tools-only breakdowns a month, no AI blueprint.
UPDATE billing.plan SET active = true WHERE key = 'starter';
UPDATE billing.plan SET active = false WHERE key IN ('builder','studio');
UPDATE billing.topup SET active = false WHERE key IN ('credits_250','credits_1000');

INSERT INTO billing.plan(key, name, monthly_credits, price_cents, byok, features, quotas, position, currency, active, blueprint_monthly) VALUES
  ('bp_pro', 'Student Pro', 0, 1350000, false, '["10 blueprints a month","Full library access","WhatsApp delivery (coming soon)"]'::jsonb,
   (SELECT quotas FROM billing.plan WHERE key = 'starter'), 10, 'NGN', true, 10)
ON CONFLICT (key) DO NOTHING;
INSERT INTO billing.topup(key, name, credits, price_cents, expires_days, currency, active, kind) VALUES
  ('bp_single', 'Single Blueprint', 1, 250000, NULL, 'NGN', true, 'blueprint_credits'),
  ('bp_5', '5 credits', 5, 750000, NULL, 'NGN', true, 'blueprint_credits'),
  ('bp_20', '20 credits', 20, 2700000, NULL, 'NGN', true, 'blueprint_credits'),
  ('bp_50', '50 credits', 50, 6500000, NULL, 'NGN', true, 'blueprint_credits')
ON CONFLICT (key) DO NOTHING;
INSERT INTO billing.plan_price(plan_key, currency, amount_minor, interval, status, price_version)
  VALUES ('bp_pro', 'NGN', 1350000, 'monthly', 'approved', '2026-11-19-blueprint') ON CONFLICT DO NOTHING;
INSERT INTO billing.topup_price(topup_key, currency, amount_minor, status, price_version)
  SELECT key, 'NGN', price_cents, 'approved', '2026-11-19-blueprint' FROM billing.topup WHERE kind = 'blueprint_credits' ON CONFLICT DO NOTHING;

-- ── Tenant tables ───────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE blueprint.video (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES core."user"(id),
  title          text NOT NULL DEFAULT '' CHECK (length(title) <= 200),
  storage_path   text,                                   -- normalized mp4 in the videos-inbox bucket
  upload_path    text,                                   -- raw upload, deleted after normalization
  sha256         text CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'),
  duration_sec   integer, size_bytes bigint,
  source_kind    text NOT NULL DEFAULT 'upload' CHECK (source_kind IN ('upload','link')),
  source_url     text,                                   -- link mode only; never shown publicly
  source_deleted boolean NOT NULL DEFAULT false,
  deleted_at     timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, id)
);
CREATE INDEX video_sha_idx ON blueprint.video(sha256);

CREATE TABLE blueprint.job (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  video_id        uuid NOT NULL,
  user_id         uuid NOT NULL REFERENCES core."user"(id),
  mode            text NOT NULL CHECK (mode IN ('breakdown','blueprint')),
  status          text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','delivered','failed','cached','cancelled')),
  stage           text CHECK (stage IN ('S0','S1','S2','S3','S4','S5','S6')),
  progress        jsonb NOT NULL DEFAULT '{}'::jsonb,       -- {label, done, total}
  attestation     boolean NOT NULL DEFAULT false,           -- rights attestation (required in link mode)
  error           text,
  attempts        integer NOT NULL DEFAULT 0,
  cost_usd        numeric(10,6) NOT NULL DEFAULT 0,
  credits_charged numeric(6,1) NOT NULL DEFAULT 0,
  charge_source   text CHECK (charge_source IN ('free','allowance','seat','credits')),
  claimed_by      text, claimed_at timestamptz, heartbeat_at timestamptz,
  blueprint_id    uuid,
  created_at      timestamptz NOT NULL DEFAULT now(),
  delivered_at    timestamptz,
  UNIQUE (workspace_id, id),
  FOREIGN KEY (workspace_id, video_id) REFERENCES blueprint.video(workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX job_queue_idx ON blueprint.job(status, created_at) WHERE status = 'queued';
CREATE INDEX job_ws_idx ON blueprint.job(workspace_id, created_at DESC);

CREATE TABLE blueprint.analysis (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  video_id     uuid NOT NULL,
  job_id       uuid NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('tools_only','vision','toon')),
  video_md     text,
  scene_json   jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, video_id) REFERENCES blueprint.video(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, job_id) REFERENCES blueprint.job(workspace_id, id) ON DELETE CASCADE
);

CREATE TABLE blueprint.blueprint (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  video_id     uuid NOT NULL,
  job_id       uuid NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('breakdown','blueprint')),
  title        text NOT NULL DEFAULT '',
  payload      jsonb NOT NULL,                            -- the structured blueprint (tech spec §9)
  package      jsonb NOT NULL DEFAULT '{}'::jsonb,        -- storage paths: pdf, md, json, prompts zip, report
  version      text NOT NULL,                             -- prompt-template version used
  library_opt_in boolean NOT NULL DEFAULT false,          -- owner's explicit opt-in to the shared library
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, id),
  FOREIGN KEY (workspace_id, video_id) REFERENCES blueprint.video(workspace_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, job_id) REFERENCES blueprint.job(workspace_id, id) ON DELETE CASCADE
);

CREATE TABLE blueprint.llm_call (                          -- THE data-analysis ledger (tech spec §8)
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id            uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  job_id                  uuid NOT NULL,
  stage                   text NOT NULL CHECK (stage IN ('perception','vision','synthesis','formatting','toon')),
  model                   text NOT NULL,                  -- the model that actually answered
  provider                text,                           -- the upstream provider OpenRouter routed to (the route actually used)
  prompt_template         text, prompt_template_version text,
  tokens_in               integer, tokens_out integer,
  cost_usd                numeric(10,6), latency_ms integer,
  status                  text NOT NULL CHECK (status IN ('ok','fallback','error','blocked')),
  error                   text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, job_id) REFERENCES blueprint.job(workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX llm_call_job_idx ON blueprint.llm_call(job_id);
CREATE INDEX llm_call_day_idx ON blueprint.llm_call(created_at);

-- Blueprint credits, in half-credit steps (a cache hit or a library unlock costs 0.5). Never expire.
CREATE TABLE blueprint.credit_ledger (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  user_id      uuid REFERENCES core."user"(id),
  delta        numeric(6,1) NOT NULL CHECK (delta <> 0 AND delta * 2 = round(delta * 2)),
  reason       text NOT NULL CHECK (reason IN ('purchase','consumption','refund','admin_grant','library_unlock','reversal')),
  ref          text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, reason, ref)                       -- idempotent grants, charges and refunds
);

-- Academy settings for a team workspace (seats are workspace members; set by Aitherly staff after the contract).
CREATE TABLE blueprint.academy (
  workspace_id     uuid PRIMARY KEY REFERENCES core.workspace(id) ON DELETE CASCADE,
  seat_limit       integer NOT NULL DEFAULT 0 CHECK (seat_limit >= 0),
  monthly_seat_cap integer NOT NULL DEFAULT 5 CHECK (monthly_seat_cap >= 0),
  active           boolean NOT NULL DEFAULT true,
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE blueprint.collection (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  description  text NOT NULL DEFAULT '',
  created_by   uuid REFERENCES core."user"(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, id)
);
CREATE TABLE blueprint.collection_item (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  collection_id uuid NOT NULL,
  library_id    uuid,                                     -- a shared library item, or
  blueprint_id  uuid,                                     -- one of this workspace's blueprints
  position      integer NOT NULL DEFAULT 0,
  CHECK ((library_id IS NULL) <> (blueprint_id IS NULL)),
  FOREIGN KEY (workspace_id, collection_id) REFERENCES blueprint.collection(workspace_id, id) ON DELETE CASCADE
);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['blueprint.video','blueprint.job','blueprint.analysis','blueprint.blueprint','blueprint.llm_call',
                           'blueprint.credit_ledger','blueprint.academy','blueprint.collection','blueprint.collection_item'] LOOP
    PERFORM core.apply_tenant_policy(t::regclass);
    INSERT INTO core.tenant_table(table_name, owner_module) VALUES (t, 'blueprint') ON CONFLICT DO NOTHING;
  END LOOP;
END $$;

-- ── System tables (no tenant data) ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE blueprint.prompt_template (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL, version text NOT NULL,
  content    text NOT NULL, sha256 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name, version)
);

-- Dedupe cache: the newest delivered result per normalized-file hash (any tenant). A cache hit copies it into the
-- requesting workspace; the original owner's identity is never stored here.
CREATE TABLE blueprint.cache (
  sha256     text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  kind       text NOT NULL CHECK (kind IN ('breakdown','blueprint')),
  title      text NOT NULL DEFAULT '',
  payload    jsonb NOT NULL, package jsonb NOT NULL, version text NOT NULL,
  duration_sec integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sha256, kind)
);

-- The shared Blueprint Library: curated by Aitherly (seeded canonical blueprints, or an owner's explicit opt-in).
CREATE TABLE blueprint.library_item (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{3,80}$'),
  title        text NOT NULL, niche text NOT NULL, summary text NOT NULL DEFAULT '',
  duration_sec integer,
  payload      jsonb NOT NULL, package jsonb NOT NULL DEFAULT '{}'::jsonb, version text NOT NULL,
  published    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE blueprint.abuse_report (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject        text NOT NULL CHECK (length(subject) BETWEEN 3 AND 300),  -- link, blueprint id or library slug
  reporter_email text NOT NULL CHECK (reporter_email ~ '^[^@\s]+@[^@\s]+$'),
  reason         text NOT NULL CHECK (length(reason) BETWEEN 10 AND 4000),
  status         text NOT NULL DEFAULT 'open' CHECK (status IN ('open','actioned','dismissed')),
  note           text NOT NULL DEFAULT '',
  created_at     timestamptz NOT NULL DEFAULT now(),
  resolved_at    timestamptz
);

-- ── Functions ───────────────────────────────────────────────────────────────────────────────────────────────────
-- Worker: claim the oldest queued job (one at a time per worker), returning what it needs to set its tenant context.
CREATE FUNCTION blueprint.claim_job(p_worker text) RETURNS TABLE(job_id uuid, workspace_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
BEGIN
  RETURN QUERY
  WITH next AS (
    SELECT j.id FROM blueprint.job j WHERE j.status = 'queued' ORDER BY j.created_at FOR UPDATE SKIP LOCKED LIMIT 1
  )
  UPDATE blueprint.job j SET status = 'running', claimed_by = p_worker, claimed_at = now(), heartbeat_at = now(), attempts = j.attempts + 1
    FROM next WHERE j.id = next.id RETURNING j.id, j.workspace_id;
END $$;

-- Sweep: running jobs whose heartbeat stopped (worker died) go back to the queue, or fail after 3 attempts.
CREATE FUNCTION blueprint.requeue_stale(p_minutes integer DEFAULT 10) RETURNS TABLE(job_id uuid, workspace_id uuid, new_status text)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
  UPDATE blueprint.job SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'queued' END,
         error = CASE WHEN attempts >= 3 THEN 'The analysis stopped repeatedly. Your credit was refunded.' ELSE error END,
         claimed_by = NULL
   WHERE status = 'running' AND heartbeat_at < now() - make_interval(mins => p_minutes)
  RETURNING id, workspace_id, status
$$;

CREATE FUNCTION blueprint.cached(p_sha256 text, p_kind text) RETURNS blueprint.cache
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
  SELECT * FROM blueprint.cache WHERE sha256 = p_sha256 AND kind = p_kind
$$;


CREATE FUNCTION blueprint.cache_put(p_sha256 text, p_kind text, p_title text, p_payload jsonb, p_package jsonb, p_version text, p_duration integer) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
  INSERT INTO blueprint.cache(sha256, kind, title, payload, package, version, duration_sec) VALUES (p_sha256, p_kind, p_title, p_payload, p_package, p_version, p_duration)
  ON CONFLICT (sha256, kind) DO UPDATE SET title = excluded.title, payload = excluded.payload, package = excluded.package, version = excluded.version,
    duration_sec = excluded.duration_sec, created_at = now()
$$;
-- A deleted video takes its cached result with it (its package files are deleted too).
CREATE FUNCTION blueprint.cache_forget(p_prefix text) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
  WITH d AS (DELETE FROM blueprint.cache WHERE p_prefix ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/$' AND package->>'json' LIKE p_prefix || '%' RETURNING 1) SELECT count(*)::int FROM d
$$;

CREATE FUNCTION blueprint.report_abuse(p_subject text, p_email text, p_reason text) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
  INSERT INTO blueprint.abuse_report(subject, reporter_email, reason) VALUES (p_subject, p_email, p_reason) RETURNING id
$$;



-- Bytes held in the Blueprint buckets (Supabase's storage.objects); null where that schema does not exist (local).
CREATE FUNCTION blueprint.storage_bytes() RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE v bigint;
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN RETURN NULL; END IF;
  EXECUTE $q$SELECT coalesce(sum((metadata->>'size')::bigint), 0) FROM storage.objects WHERE bucket_id IN ('videos-inbox','packages')$q$ INTO v;
  RETURN v;
EXCEPTION WHEN insufficient_privilege THEN RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION blueprint.storage_bytes() FROM PUBLIC;

-- ── Admin (app_admin calls these only; no table privileges) ─────────────────────────────────────────────────────
CREATE FUNCTION core.admin_bp_overview(p_from timestamptz, p_to timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, blueprint, core AS $$
  SELECT jsonb_build_object(
    'jobs', (SELECT coalesce(jsonb_object_agg(status, n), '{}') FROM (SELECT status, count(*) n FROM blueprint.job WHERE created_at BETWEEN p_from AND p_to GROUP BY 1) x),
    'by_mode', (SELECT coalesce(jsonb_object_agg(mode, n), '{}') FROM (SELECT mode, count(*) n FROM blueprint.job WHERE created_at BETWEEN p_from AND p_to GROUP BY 1) x),
    'cache_hit_rate', (SELECT CASE WHEN count(*) FILTER (WHERE status IN ('delivered','cached')) = 0 THEN NULL
        ELSE round(count(*) FILTER (WHERE status = 'cached')::numeric / count(*) FILTER (WHERE status IN ('delivered','cached')), 4) END
        FROM blueprint.job WHERE created_at BETWEEN p_from AND p_to),
    'cost_usd', (SELECT coalesce(sum(cost_usd), 0) FROM blueprint.llm_call WHERE created_at BETWEEN p_from AND p_to),
    'avg_cost_per_blueprint', (SELECT round(avg(cost_usd), 4) FROM blueprint.job WHERE mode = 'blueprint' AND status = 'delivered' AND created_at BETWEEN p_from AND p_to),
    'cost_by_stage', (SELECT coalesce(jsonb_object_agg(stage, c), '{}') FROM (SELECT stage, round(sum(cost_usd), 4) c FROM blueprint.llm_call WHERE created_at BETWEEN p_from AND p_to GROUP BY 1) x),
    'cost_by_model', (SELECT coalesce(jsonb_agg(x ORDER BY x.cost DESC), '[]') FROM (SELECT model, provider, stage, count(*) calls, round(sum(cost_usd), 4) cost,
        percentile_disc(0.5) WITHIN GROUP (ORDER BY latency_ms) p50_ms, percentile_disc(0.95) WITHIN GROUP (ORDER BY latency_ms) p95_ms,
        count(*) FILTER (WHERE status = 'error') errors FROM blueprint.llm_call WHERE created_at BETWEEN p_from AND p_to GROUP BY 1, 2, 3) x),
    'cost_by_day', (SELECT coalesce(jsonb_agg(x ORDER BY x.on_date), '[]') FROM (SELECT date_trunc('day', created_at)::date on_date, round(sum(cost_usd), 4) cost, count(*) calls
        FROM blueprint.llm_call WHERE created_at BETWEEN p_from AND p_to GROUP BY 1) x),
    'failures', (SELECT coalesce(jsonb_agg(x), '[]') FROM (SELECT stage, left(error, 120) error, count(*) n FROM blueprint.llm_call
        WHERE status = 'error' AND created_at BETWEEN p_from AND p_to GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 10) x),
    'credits', (SELECT coalesce(jsonb_object_agg(reason, d), '{}') FROM (SELECT reason, sum(delta) d FROM blueprint.credit_ledger WHERE created_at BETWEEN p_from AND p_to GROUP BY 1) x),
    'open_abuse', (SELECT count(*) FROM blueprint.abuse_report WHERE status = 'open'),
    'library_items', (SELECT count(*) FROM blueprint.library_item WHERE published),
    'queue_waiting', (SELECT count(*) FROM blueprint.job WHERE status = 'queued'),
    'queue_running', (SELECT count(*) FROM blueprint.job WHERE status = 'running'),
    'oldest_waiting_min', (SELECT round(extract(epoch FROM now() - min(created_at)) / 60) FROM blueprint.job WHERE status = 'queued'),
    -- Supabase Free plan budgets: worker downloads of uploads count as egress (5 GB/month); storage holds 1 GB in total.
    'upload_egress_month_bytes', (SELECT coalesce(sum(size_bytes), 0) FROM blueprint.video WHERE source_kind = 'upload' AND created_at >= date_trunc('month', now())),
    'storage_bytes', blueprint.storage_bytes())
$$;

CREATE FUNCTION core.admin_bp_jobs(p_status text, p_limit int) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, blueprint, core AS $$
  SELECT coalesce(jsonb_agg(x ORDER BY x.created_at DESC), '[]') FROM (
    SELECT j.id, j.mode, j.status, j.stage, j.attempts, j.cost_usd, j.credits_charged, j.charge_source, left(j.error, 200) error,
           j.claimed_by, j.heartbeat_at, j.created_at, j.delivered_at, w.slug workspace, u.email, v.duration_sec, v.source_kind
      FROM blueprint.job j JOIN core.workspace w ON w.id = j.workspace_id JOIN core."user" u ON u.id = j.user_id
      JOIN blueprint.video v ON v.id = j.video_id
     WHERE p_status IS NULL OR j.status = p_status
     ORDER BY j.created_at DESC LIMIT least(greatest(p_limit, 1), 200)) x
$$;

-- Credit grant (or correction) by staff; recorded in the ledger and the audit log by the caller.
CREATE FUNCTION core.admin_bp_grant(p_workspace uuid, p_delta numeric, p_note text, p_admin uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, blueprint, core AS $$
DECLARE v_ref text := 'admin:' || gen_random_uuid()::text;
BEGIN
  IF p_delta = 0 OR p_delta * 2 <> round(p_delta * 2) OR abs(p_delta) > 1000 THEN RAISE EXCEPTION 'delta must be a non-zero multiple of 0.5 up to 1000'; END IF;
  IF length(coalesce(p_note, '')) < 3 THEN RAISE EXCEPTION 'a note is required'; END IF;
  INSERT INTO blueprint.credit_ledger(workspace_id, user_id, delta, reason, ref) VALUES (p_workspace, p_admin, p_delta, 'admin_grant', v_ref);
  INSERT INTO audit.events(workspace_id, action, actor_kind, actor_id, target_kind, target_id, data)
    VALUES (p_workspace, 'admin.blueprint_credits', 'user', p_admin::text, 'workspace', p_workspace::text, jsonb_build_object('delta', p_delta, 'note', left(p_note, 300)));
  RETURN jsonb_build_object('ref', v_ref, 'balance', (SELECT coalesce(sum(delta), 0) FROM blueprint.credit_ledger WHERE workspace_id = p_workspace));
END $$;

CREATE FUNCTION core.admin_bp_set_academy(p_workspace uuid, p_seats int, p_cap int, p_active boolean, p_admin uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, blueprint, core AS $$
BEGIN
  INSERT INTO blueprint.academy(workspace_id, seat_limit, monthly_seat_cap, active, updated_at) VALUES (p_workspace, p_seats, p_cap, p_active, now())
    ON CONFLICT (workspace_id) DO UPDATE SET seat_limit = excluded.seat_limit, monthly_seat_cap = excluded.monthly_seat_cap, active = excluded.active, updated_at = now();
  INSERT INTO audit.events(workspace_id, action, actor_kind, actor_id, target_kind, target_id, data)
    VALUES (p_workspace, 'admin.academy_settings', 'user', p_admin::text, 'workspace', p_workspace::text, jsonb_build_object('seats', p_seats, 'cap', p_cap, 'active', p_active));
END $$;

CREATE FUNCTION core.admin_bp_abuse(p_status text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
  SELECT coalesce(jsonb_agg(a ORDER BY a.created_at DESC), '[]') FROM blueprint.abuse_report a WHERE p_status IS NULL OR a.status = p_status
$$;
CREATE FUNCTION core.admin_bp_resolve_abuse(p_id uuid, p_status text, p_note text, p_admin uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
BEGIN
  IF p_status NOT IN ('actioned','dismissed') THEN RAISE EXCEPTION 'status must be actioned or dismissed'; END IF;
  UPDATE blueprint.abuse_report SET status = p_status, note = left(coalesce(p_note, ''), 2000), resolved_at = now() WHERE id = p_id;
  INSERT INTO audit.events(action, actor_kind, actor_id, target_kind, target_id, data) VALUES ('admin.abuse_' || p_status, 'user', p_admin::text, 'abuse_report', p_id::text, '{}');
END $$;

-- Publish a delivered blueprint to the shared library (seeding or an owner's explicit opt-in).
CREATE FUNCTION core.admin_bp_publish(p_blueprint uuid, p_slug text, p_title text, p_niche text, p_summary text, p_admin uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
DECLARE v_id uuid; b blueprint.blueprint;
BEGIN
  SELECT * INTO b FROM blueprint.blueprint WHERE id = p_blueprint AND kind = 'blueprint';
  IF NOT FOUND THEN RAISE EXCEPTION 'blueprint not found'; END IF;
  INSERT INTO blueprint.library_item(slug, title, niche, summary, duration_sec, payload, package, version)
    VALUES (p_slug, p_title, p_niche, p_summary, (SELECT duration_sec FROM blueprint.video WHERE id = b.video_id), b.payload, b.package, b.version)
    RETURNING id INTO v_id;
  INSERT INTO audit.events(action, actor_kind, actor_id, target_kind, target_id, data) VALUES ('admin.library_publish', 'user', p_admin::text, 'library_item', v_id::text, jsonb_build_object('slug', p_slug));
  RETURN v_id;
END $$;

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['core.admin_bp_overview(timestamptz, timestamptz)', 'core.admin_bp_jobs(text, int)', 'core.admin_bp_grant(uuid, numeric, text, uuid)',
    'core.admin_bp_set_academy(uuid, int, int, boolean, uuid)', 'core.admin_bp_abuse(text)', 'core.admin_bp_resolve_abuse(uuid, text, text, uuid)',
    'core.admin_bp_publish(uuid, text, text, text, text, uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO app_admin', f);
  END LOOP;
END $$;

-- ── Role and grants ─────────────────────────────────────────────────────────────────────────────────────────────
RESET ROLE;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_blueprint') THEN CREATE ROLE app_blueprint NOLOGIN NOBYPASSRLS; END IF;
END $$;
GRANT app_blueprint TO app_login;
SET ROLE aitherly_owner;

GRANT USAGE ON SCHEMA blueprint TO app_blueprint, app_billing, app_core;
GRANT USAGE ON SCHEMA core, billing TO app_blueprint;
GRANT SELECT, INSERT, UPDATE, DELETE ON blueprint.video, blueprint.job, blueprint.analysis, blueprint.blueprint, blueprint.collection,
  blueprint.collection_item TO app_blueprint;
GRANT SELECT, INSERT ON blueprint.llm_call, blueprint.credit_ledger TO app_blueprint;
GRANT SELECT ON blueprint.academy, blueprint.library_item, blueprint.prompt_template TO app_blueprint;
GRANT INSERT ON blueprint.prompt_template TO app_blueprint;
GRANT SELECT, INSERT ON blueprint.credit_ledger TO app_billing;                 -- payment confirmation grants credits
GRANT SELECT ON billing.plan, billing.topup, billing.subscription TO app_blueprint;
GRANT SELECT ON core.workspace, core.membership, core."user" TO app_blueprint;
REVOKE ALL ON FUNCTION blueprint.report_abuse(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blueprint.report_abuse(text, text, text) TO app_core;
REVOKE ALL ON FUNCTION blueprint.claim_job(text), blueprint.requeue_stale(integer), blueprint.cached(text, text), blueprint.cache_put(text, text, text, jsonb, jsonb, text, integer), blueprint.cache_forget(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blueprint.claim_job(text), blueprint.requeue_stale(integer), blueprint.cached(text, text), blueprint.cache_put(text, text, text, jsonb, jsonb, text, integer), blueprint.cache_forget(text) TO app_blueprint;

RESET ROLE;
