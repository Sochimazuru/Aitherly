-- Add explicit provenance for facts retrieved from public web research.
SET ROLE aitherly_owner;

ALTER TABLE founder.analysis
  DROP CONSTRAINT IF EXISTS analysis_provenance_check;

ALTER TABLE founder.analysis
  ADD CONSTRAINT analysis_provenance_check
  CHECK (provenance IN ('ai_generated', 'calculated', 'simulated', 'web_researched', 'tool_result'));

RESET ROLE;
