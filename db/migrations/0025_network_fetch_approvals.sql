-- Permit explicit human approval for the bounded public-web research tool.
-- Existing approval permissions remain unchanged; this only adds network_fetch.
SET ROLE aitherly_owner;

ALTER TABLE runtime.approval
  DROP CONSTRAINT IF EXISTS approval_permission_check;

ALTER TABLE runtime.approval
  ADD CONSTRAINT approval_permission_check
  CHECK (permission IN ('publish', 'external_message', 'spend', 'network_fetch'));

RESET ROLE;
