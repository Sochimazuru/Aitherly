-- 0019 Workspace invitations that can be accepted, and the post-signup product tour state.
-- Append-only.
SET ROLE aitherly_owner;

-- ── Invitation acceptance. The invitee proves the address by signing in with that verified
-- email; the token (hashed at rest) identifies the invitation. Returns the workspace slug,
-- or an error code: 'invalid' (unknown, used or revoked), 'expired', 'email_mismatch', 'unverified'.
CREATE FUNCTION core.accept_invitation(p_token_hash text, p_user uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE i core.invitation%ROWTYPE; u record; slug text;
BEGIN
  SELECT * INTO i FROM core.invitation WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND OR i.status <> 'pending' THEN RETURN 'error:invalid'; END IF;
  IF i.expires_at <= now() THEN RETURN 'error:expired'; END IF;
  SELECT email, email_verified_at INTO u FROM core."user" WHERE id = p_user;
  IF u.email IS DISTINCT FROM i.email THEN RETURN 'error:email_mismatch'; END IF;
  IF u.email_verified_at IS NULL THEN RETURN 'error:unverified'; END IF;
  INSERT INTO core.membership(workspace_id, user_id, role) VALUES (i.workspace_id, p_user, i.role) ON CONFLICT DO NOTHING;
  UPDATE core.invitation SET status = 'accepted' WHERE id = i.id;
  INSERT INTO audit.events(workspace_id, action, actor_kind, actor_id, target_kind, target_id, data)
  VALUES (i.workspace_id, 'member.joined', 'user', p_user::text, 'invitation', i.id::text, jsonb_build_object('role', i.role));
  SELECT w.slug INTO slug FROM core.workspace w WHERE w.id = i.workspace_id;
  RETURN slug;
END $$;
REVOKE ALL ON FUNCTION core.accept_invitation(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.accept_invitation(text, uuid) TO app_auth;

-- Invitation details for the landing page (workspace name, role, inviter, state): no secrets.
CREATE FUNCTION core.invitation_preview(p_token_hash text)
RETURNS TABLE (workspace_name text, role text, email text, inviter text, status text, expired boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  SELECT w.name, i.role, i.email, coalesce(u.display_name, 'A teammate'), i.status, i.expires_at <= now()
  FROM core.invitation i JOIN core.workspace w ON w.id = i.workspace_id LEFT JOIN core."user" u ON u.id = i.invited_by
  WHERE i.token_hash = p_token_hash
$$;
REVOKE ALL ON FUNCTION core.invitation_preview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.invitation_preview(text) TO app_auth;

-- ── Product tour, per user (not per workspace). Existing accounts are marked completed so the
-- tour is never forced on them; accounts created from now on start 'pending'.
ALTER TABLE core."user"
  ADD COLUMN tour_status text NOT NULL DEFAULT 'completed' CHECK (tour_status IN ('pending','in_progress','completed','skipped')),
  ADD COLUMN tour_step integer NOT NULL DEFAULT 0 CHECK (tour_step BETWEEN 0 AND 50),
  ADD COLUMN tour_updated_at timestamptz;
ALTER TABLE core."user" ALTER COLUMN tour_status SET DEFAULT 'pending';
GRANT UPDATE (tour_status, tour_step, tour_updated_at) ON core."user" TO app_auth;

RESET ROLE;
