-- 0027 Blueprint queue for launch traffic.
--
-- 1. Paid blueprints are claimed before free breakdowns (then oldest first), so a wave of free sign-ups never
--    delays a paying customer.
-- 2. Worker presence: each analysis worker instance checks in every 30 s. It drives the autoscaler (how many
--    instances are alive, which one acts) and the job page's time estimate.
-- 3. job.preview: early results the worker writes as stages finish (shot count, pacing, first scenes), shown on the
--    job page before the blueprint is ready.
-- 4. queue_status(job): a caller's own queued or running job → its place in line, live workers and typical duration.
--    SECURITY DEFINER because the count spans workspaces; it returns numbers only, never another tenant's rows.
SET ROLE aitherly_owner;

ALTER TABLE blueprint.job ADD COLUMN IF NOT EXISTS preview jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION blueprint.claim_job(p_worker text) RETURNS TABLE(job_id uuid, workspace_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
BEGIN
  RETURN QUERY
  WITH next AS (
    SELECT j.id FROM blueprint.job j WHERE j.status = 'queued'
     ORDER BY (j.mode = 'blueprint') DESC, j.created_at FOR UPDATE SKIP LOCKED LIMIT 1
  )
  UPDATE blueprint.job j SET status = 'running', claimed_by = p_worker, claimed_at = now(), heartbeat_at = now(), attempts = j.attempts + 1
    FROM next WHERE j.id = next.id RETURNING j.id, j.workspace_id;
END $$;

-- No tenant data: instance ids and timestamps only. Reached through the functions below.
CREATE TABLE blueprint.worker_presence (
  worker_id  text PRIMARY KEY,
  busy       boolean NOT NULL DEFAULT false,
  seen_at    timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION blueprint.worker_beat(p_worker text, p_busy boolean, p_leaving boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
BEGIN
  IF p_leaving THEN
    DELETE FROM blueprint.worker_presence WHERE worker_id = p_worker;
  ELSE
    INSERT INTO blueprint.worker_presence(worker_id, busy, seen_at) VALUES (p_worker, p_busy, now())
      ON CONFLICT (worker_id) DO UPDATE SET busy = excluded.busy, seen_at = now();
  END IF;
  DELETE FROM blueprint.worker_presence WHERE seen_at < now() - interval '5 minutes';
END $$;

-- Queue depth for the autoscaler. leader = the alive instance with the smallest id (only it calls the Render API).
CREATE FUNCTION blueprint.queue_depth() RETURNS TABLE(queued integer, running integer, workers integer, leader text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
  SELECT (SELECT count(*) FROM blueprint.job WHERE status = 'queued')::int,
         (SELECT count(*) FROM blueprint.job WHERE status = 'running')::int,
         (SELECT count(*) FROM blueprint.worker_presence WHERE seen_at > now() - interval '2 minutes')::int,
         (SELECT min(worker_id) FROM blueprint.worker_presence WHERE seen_at > now() - interval '2 minutes')
$$;

-- The caller's job only (RLS context app.workspace_id). ahead = queued jobs that will be claimed first.
-- avg_seconds = median claim-to-delivery time of the last 30 delivered jobs of the same mode (NULL until there are some).
CREATE FUNCTION blueprint.queue_status(p_job uuid) RETURNS TABLE(ahead integer, running integer, workers integer, avg_seconds integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, blueprint AS $$
  WITH me AS (
    SELECT id, mode, created_at FROM blueprint.job
     WHERE id = p_job AND workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid AND status IN ('queued', 'running')
  )
  SELECT (SELECT count(*) FROM blueprint.job q WHERE q.status = 'queued' AND q.id <> me.id
            AND ((q.mode = 'blueprint') > (me.mode = 'blueprint') OR ((q.mode = 'blueprint') = (me.mode = 'blueprint') AND q.created_at < me.created_at)))::int,
         (SELECT count(*) FROM blueprint.job WHERE status = 'running')::int,
         (SELECT count(*) FROM blueprint.worker_presence WHERE seen_at > now() - interval '2 minutes')::int,
         (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM d.delivered_at - d.claimed_at))::int
            FROM (SELECT delivered_at, claimed_at FROM blueprint.job WHERE mode = me.mode AND status = 'delivered' AND claimed_at IS NOT NULL
                   ORDER BY delivered_at DESC LIMIT 30) d)
    FROM me
$$;

REVOKE ALL ON FUNCTION blueprint.worker_beat(text, boolean, boolean), blueprint.queue_depth(), blueprint.queue_status(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION blueprint.worker_beat(text, boolean, boolean), blueprint.queue_depth(), blueprint.queue_status(uuid) TO app_blueprint;
-- The worker posts "your blueprint is ready" to the in-app notifications of the job's workspace.
GRANT INSERT ON core.notification TO app_blueprint;

RESET ROLE;
