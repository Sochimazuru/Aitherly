-- 0011 Modules that show "edited by" names read core.user (RLS still limits rows to
-- the reader and people who share a workspace with them).
SET ROLE aitherly_owner;
GRANT SELECT ON core."user" TO app_founder, app_design, app_growth;
RESET ROLE;
