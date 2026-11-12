-- 0004 Runtime (Infrastructure, ADR-017) and the Postgres job queue (ADR-007, ADR-019).
-- Generic execution primitives: agent registry mirror, threads, messages, runs, steps,
-- events, tool calls and approvals. Product agent features live in the agents schema.
SET ROLE aitherly_owner;

-- Deploy-time mirror of code-defined agents. Never edited at runtime.
CREATE TABLE runtime.agent_version (
  key           text NOT NULL,
  version       integer NOT NULL,
  module        text NOT NULL,
  display_name  text NOT NULL,
  strategy      text NOT NULL,
  startable_via text NOT NULL CHECK (startable_via IN ('api','module','internal')),
  prompt_hash   text NOT NULL,
  deployed_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key, version)
);

CREATE TABLE runtime.thread (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  project_id   uuid,
  title        text NOT NULL,
  kind         text NOT NULL DEFAULT 'chat' CHECK (kind IN ('chat','team','system')),
  created_by   uuid REFERENCES core."user"(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX thread_ws_idx ON runtime.thread(workspace_id, project_id, updated_at DESC);

CREATE TABLE runtime.run (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  project_id       uuid,
  thread_id        uuid,
  parent_run_id    uuid,
  agent_key        text NOT NULL,
  agent_version    integer NOT NULL,
  status           text NOT NULL DEFAULT 'queued'
                   CHECK (status IN ('queued','running','waiting_input','waiting_approval','succeeded','failed','cancelled')),
  input            jsonb NOT NULL DEFAULT '{}'::jsonb,
  output           jsonb,
  state            jsonb NOT NULL DEFAULT '{}'::jsonb,
  error            jsonb,
  reservation_id   uuid,
  idempotency_key  text,
  started_by       uuid REFERENCES core."user"(id),
  started_via      text NOT NULL DEFAULT 'api' CHECK (started_via IN ('api','module','internal')),
  attempt          integer NOT NULL DEFAULT 0,
  lease_until      timestamptz,
  cancel_requested boolean NOT NULL DEFAULT false,
  usable_output    boolean NOT NULL DEFAULT false,
  credits_held     integer NOT NULL DEFAULT 0,
  credits_consumed integer NOT NULL DEFAULT 0,
  key_source       text NOT NULL DEFAULT 'platform',
  retry_of         uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  started_at       timestamptz,
  finished_at      timestamptz,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (thread_id, workspace_id) REFERENCES runtime.thread(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (parent_run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (reservation_id, workspace_id) REFERENCES billing.reservation(id, workspace_id),
  FOREIGN KEY (agent_key, agent_version) REFERENCES runtime.agent_version(key, version)
);
CREATE INDEX run_ws_thread_idx ON runtime.run(workspace_id, thread_id, created_at);
CREATE INDEX run_ws_status_idx ON runtime.run(workspace_id, status);
CREATE INDEX run_ws_created_idx ON runtime.run(workspace_id, created_at DESC);
CREATE INDEX run_parent_idx ON runtime.run(parent_run_id);
CREATE UNIQUE INDEX run_idem_uk ON runtime.run(workspace_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE TRIGGER run_touch BEFORE UPDATE ON runtime.run FOR EACH ROW EXECUTE FUNCTION core.touch_updated_at();

CREATE TABLE runtime.message (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL,
  thread_id     uuid NOT NULL,
  run_id        uuid,
  role          text NOT NULL CHECK (role IN ('user','agent','system')),
  author_user_id uuid REFERENCES core."user"(id),
  agent_key     text,
  body          text NOT NULL,
  data          jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (thread_id, workspace_id) REFERENCES runtime.thread(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE SET NULL (run_id)
);
CREATE INDEX message_thread_idx ON runtime.message(workspace_id, thread_id, created_at);

CREATE TABLE runtime.run_step (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  run_id       uuid NOT NULL,
  seq          integer NOT NULL,
  name         text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('model','tool','children','approval','compute')),
  status       text NOT NULL DEFAULT 'started' CHECK (status IN ('started','completed','failed')),
  request_key  text NOT NULL,
  output       jsonb,
  credits      integer NOT NULL DEFAULT 0,
  tokens_in    integer NOT NULL DEFAULT 0,
  tokens_out   integer NOT NULL DEFAULT 0,
  provider     text,
  key_source   text,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  UNIQUE (run_id, seq),
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX run_step_ws_idx ON runtime.run_step(workspace_id);

CREATE TABLE runtime.run_event (
  id           bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL,
  run_id       uuid NOT NULL,
  type         text NOT NULL CHECK (type IN ('status','log','partial','item','approval','reply','error','step')),
  data         jsonb NOT NULL DEFAULT '{}'::jsonb,
  at           timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX run_event_run_idx ON runtime.run_event(run_id, id);
CREATE INDEX run_event_ws_idx ON runtime.run_event(workspace_id, at);

CREATE TABLE runtime.approval (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL,
  run_id        uuid NOT NULL,
  step_seq      integer NOT NULL,
  tool_key      text NOT NULL,
  permission    text NOT NULL CHECK (permission IN ('publish','external_message','spend')),
  summary       text NOT NULL,
  proposed      jsonb NOT NULL DEFAULT '{}'::jsonb,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
  decided_by    uuid REFERENCES core."user"(id),
  decided_at    timestamptz,
  decision_note text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  UNIQUE (run_id, step_seq),
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX approval_ws_status_idx ON runtime.approval(workspace_id, status, created_at DESC);

CREATE TABLE runtime.tool_call (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL,
  run_id          uuid NOT NULL,
  step_seq        integer NOT NULL,
  tool_key        text NOT NULL,
  args            jsonb NOT NULL DEFAULT '{}'::jsonb,
  result          jsonb,
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed','denied')),
  approval_id     uuid,
  idempotency_key text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz,
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (approval_id, workspace_id) REFERENCES runtime.approval(id, workspace_id)
);
CREATE INDEX tool_call_run_idx ON runtime.tool_call(run_id);
CREATE UNIQUE INDEX tool_call_idem_uk ON runtime.tool_call(workspace_id, idempotency_key);

SELECT core.apply_tenant_policy('runtime.thread');
SELECT core.apply_tenant_policy('runtime.run');
SELECT core.apply_tenant_policy('runtime.message');
SELECT core.apply_tenant_policy('runtime.run_step');
SELECT core.apply_tenant_policy('runtime.run_event');
SELECT core.apply_tenant_policy('runtime.approval');
SELECT core.apply_tenant_policy('runtime.tool_call');
INSERT INTO core.tenant_table VALUES
  ('runtime.thread','runtime'),('runtime.run','runtime'),('runtime.message','runtime'),('runtime.run_step','runtime'),
  ('runtime.run_event','runtime'),('runtime.approval','runtime'),('runtime.tool_call','runtime');

-- ── Job queue (system schema, app_runtime only, no tenant access) ───────────────
-- Enqueueing is a plain INSERT, so it commits atomically with the run (T1, T4').
CREATE TABLE jobs.job (
  id            bigserial PRIMARY KEY,
  kind          text NOT NULL,
  workspace_id  uuid,
  run_id        uuid,
  payload       jsonb NOT NULL DEFAULT '{}'::jsonb,
  status        text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready','active','done','failed')),
  run_at        timestamptz NOT NULL DEFAULT now(),
  attempts      integer NOT NULL DEFAULT 0,
  max_attempts  integer NOT NULL DEFAULT 3,
  locked_by     text,
  locked_until  timestamptz,
  last_error    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz
);
CREATE INDEX job_ready_idx ON jobs.job(run_at) WHERE status = 'ready';
CREATE INDEX job_active_idx ON jobs.job(locked_until) WHERE status = 'active';
CREATE UNIQUE INDEX job_one_open_per_run ON jobs.job(run_id) WHERE status IN ('ready','active') AND kind = 'run.execute';

-- Worker-side verification: the workspace a run belongs to, never trusted from a payload.
CREATE FUNCTION runtime.run_workspace(p_run_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, runtime AS $$
  SELECT workspace_id FROM runtime.run WHERE id = p_run_id
$$;

-- Lease recovery sweeper (transaction review §2.5): running runs with an expired
-- lease are requeued (attempt+1) up to 3 attempts; beyond that they are returned for
-- terminal failure handling by the engine.
CREATE FUNCTION runtime.expired_leases(p_limit integer)
RETURNS TABLE (run_id uuid, workspace_id uuid, attempt integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, runtime AS $$
  SELECT id, workspace_id, attempt FROM runtime.run
  WHERE status = 'running' AND lease_until IS NOT NULL AND lease_until < now()
  ORDER BY lease_until LIMIT p_limit
$$;

-- Reservations left held by terminal runs (reconciliation / expiry sweeper).
CREATE FUNCTION runtime.orphaned_holds(p_limit integer)
RETURNS TABLE (run_id uuid, workspace_id uuid, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, runtime, billing AS $$
  SELECT r.id, r.workspace_id, r.status FROM runtime.run r JOIN billing.reservation b ON b.id = r.reservation_id
  WHERE b.status = 'held' AND r.status IN ('succeeded','failed','cancelled') AND r.finished_at < now() - interval '30 seconds'
  LIMIT p_limit
$$;

RESET ROLE;
