-- 0014 The sign-in screen lists only the seeded demo personas, not every self-created demo
-- account (those belong to whoever created them and should not be shown to others).
SET ROLE aitherly_owner;

ALTER TABLE core."user" ADD COLUMN demo_persona boolean NOT NULL DEFAULT false;
UPDATE core."user" SET demo_persona = true
WHERE is_demo AND idp_provider = 'demo'
  AND email IN ('maya@kilnandkeep.example','jonah@kilnandkeep.example','priya@kilnandkeep.example','sam@kilnandkeep.example','leo@tidewell.example');

CREATE OR REPLACE FUNCTION core.list_demo_users()
RETURNS TABLE (user_id uuid, email text, display_name text, title text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  SELECT id, email, display_name, title FROM core."user" WHERE is_demo AND idp_provider = 'demo' AND demo_persona ORDER BY created_at
$$;

-- app_core only ever edits a profile's name and title; nothing else on the user row is
-- writable by application code (identity fields change only through upsert_identity).
REVOKE UPDATE ON core."user" FROM app_core;
GRANT UPDATE (display_name, title) ON core."user" TO app_core;

RESET ROLE;
