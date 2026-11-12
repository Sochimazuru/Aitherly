-- 0009 Recovery helpers for the worker sweeper (SECURITY DEFINER, read-only, narrow).
SET ROLE aitherly_owner;

-- Fan-out parents that are waiting (no lease, no open job) while all children are terminal.
CREATE FUNCTION runtime.stalled_parents(p_limit integer)
RETURNS TABLE (run_id uuid, workspace_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, runtime, jobs AS $$
  SELECT p.id, p.workspace_id FROM runtime.run p
  WHERE p.status = 'running' AND p.lease_until IS NULL
    AND EXISTS (SELECT 1 FROM runtime.run c WHERE c.parent_run_id = p.id)
    AND NOT EXISTS (SELECT 1 FROM runtime.run c WHERE c.parent_run_id = p.id AND c.status NOT IN ('succeeded','failed','cancelled'))
    AND NOT EXISTS (SELECT 1 FROM jobs.job j WHERE j.run_id = p.id AND j.status IN ('ready','active'))
    AND p.updated_at < now() - interval '5 seconds'
  LIMIT p_limit
$$;

-- Workspaces holding grants that have passed their expiry (grant-expiry sweeper).
CREATE FUNCTION billing.workspaces_with_expired_grants(p_limit integer)
RETURNS TABLE (workspace_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, billing AS $$
  SELECT DISTINCT workspace_id FROM billing.credit_grant WHERE remaining > 0 AND expires_at <= now() LIMIT p_limit
$$;

-- Pending outbox rows (system table) are claimed by the dispatcher through app_infra.
GRANT EXECUTE ON FUNCTION runtime.stalled_parents(integer) TO app_runtime;
GRANT EXECUTE ON FUNCTION billing.workspaces_with_expired_grants(integer) TO app_billing;

RESET ROLE;
