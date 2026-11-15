-- 0018 Legal: consent records, privacy/billing contact topics, reply-to on outgoing email,
-- and completion of account deletion requests. Append-only.
SET ROLE aitherly_owner;

-- ── Consent records: which version of which document a user accepted, when and where.
-- Kept after account deletion as evidence of what was agreed (linked to the anonymised user).
CREATE TABLE core.consent_record (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES core."user"(id),
  workspace_id uuid,
  document    text NOT NULL CHECK (document IN ('terms','privacy','dpa','billing')),
  version     text NOT NULL CHECK (length(version) BETWEEN 1 AND 40),
  context     text NOT NULL CHECK (context IN ('signup','oauth_signup','checkout')),
  ip_hash     text,
  user_agent  text CHECK (user_agent IS NULL OR length(user_agent) <= 400),
  accepted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consent_record_user_idx ON core.consent_record(user_id, document, accepted_at DESC);
ALTER TABLE core.consent_record ENABLE ROW LEVEL SECURITY;
-- No policies: written only through core.record_consent, read only by the owner (admin tools).

CREATE FUNCTION core.record_consent(p_user uuid, p_workspace uuid, p_documents text[], p_versions text[], p_context text, p_ip_hash text, p_user_agent text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  IF array_length(p_documents, 1) IS DISTINCT FROM array_length(p_versions, 1) THEN RAISE EXCEPTION 'documents and versions differ in length'; END IF;
  INSERT INTO core.consent_record(user_id, workspace_id, document, version, context, ip_hash, user_agent)
  SELECT p_user, p_workspace, d, v, p_context, p_ip_hash, left(p_user_agent, 400)
  FROM unnest(p_documents, p_versions) AS t(d, v);
END $$;
REVOKE ALL ON FUNCTION core.record_consent(uuid, uuid, text[], text[], text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.record_consent(uuid, uuid, text[], text[], text, text, text) TO app_auth, app_billing;

-- ── Contact form: privacy and billing requests get their own topics (routed to their inboxes).
ALTER TABLE core.contact_message DROP CONSTRAINT contact_message_topic_check;
ALTER TABLE core.contact_message ADD CONSTRAINT contact_message_topic_check
  CHECK (topic IN ('general','demo','pricing','partnership','support','press','privacy','billing'));

CREATE OR REPLACE FUNCTION core.submit_contact(p_name text, p_email text, p_company text, p_topic text, p_message text, p_consent boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE e text := lower(trim(coalesce(p_email, '')));
BEGIN
  IF NOT coalesce(p_consent, false) THEN RETURN 'invalid'; END IF;
  IF e !~* '^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,24}$' THEN RETURN 'invalid'; END IF;
  IF length(trim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 120 THEN RETURN 'invalid'; END IF;
  IF length(trim(coalesce(p_message, ''))) NOT BETWEEN 10 AND 4000 THEN RETURN 'invalid'; END IF;
  IF p_topic NOT IN ('general','demo','pricing','partnership','support','press','privacy','billing') THEN RETURN 'invalid'; END IF;
  IF (SELECT count(*) FROM core.contact_message WHERE email = e AND created_at > now() - interval '1 hour') >= 3 THEN RETURN 'rate_limited'; END IF;
  IF (SELECT count(*) FROM core.contact_message WHERE created_at > now() - interval '1 hour') >= 200 THEN RETURN 'rate_limited'; END IF;
  INSERT INTO core.contact_message(name, email, company, topic, message, consent)
  VALUES (trim(p_name), e, nullif(trim(left(coalesce(p_company, ''), 160)), ''), p_topic, trim(p_message), true);
  RETURN 'ok';
END $$;

-- ── Outgoing email: optional Reply-To (contact-form notifications reply to the visitor).
ALTER TABLE core.email_outbox ADD COLUMN reply_to text CHECK (reply_to IS NULL OR length(reply_to) <= 254);

-- ── Account deletion: requests (deletion_requested_at) are completed after a grace period.
ALTER TABLE core."user" ADD COLUMN purged_at timestamptz;

-- Completes deletion for accounts whose request is older than p_after:
--  - workspaces where the user is the only member are deleted (all their data cascades);
--  - memberships, sign-in methods, sessions, tokens and notifications are removed;
--  - the user row is anonymised (kept so shared records show "Deleted user");
--  - contact messages and queued/sent account emails to the address are erased.
-- Consent and audit records are kept as evidence, linked only to the anonymised id.
CREATE FUNCTION core.purge_deleted_users(p_after interval) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE u record; n integer := 0;
BEGIN
  FOR u IN SELECT id, email FROM core."user" WHERE deletion_requested_at IS NOT NULL AND deletion_requested_at <= now() - p_after AND purged_at IS NULL FOR UPDATE SKIP LOCKED LOOP
    DELETE FROM core.workspace w WHERE EXISTS (SELECT 1 FROM core.membership m WHERE m.workspace_id = w.id AND m.user_id = u.id)
      AND (SELECT count(*) FROM core.membership m WHERE m.workspace_id = w.id) = 1;
    DELETE FROM core.membership WHERE user_id = u.id;
    DELETE FROM core.identity WHERE user_id = u.id;
    DELETE FROM core.password_credential WHERE user_id = u.id;
    DELETE FROM core.auth_token WHERE user_id = u.id OR email = u.email;
    DELETE FROM core.session WHERE user_id = u.id;
    DELETE FROM core.notification WHERE user_id = u.id;
    DELETE FROM core.contact_message WHERE email = u.email;
    UPDATE core.email_outbox SET to_email = 'erased@deleted.invalid', subject = 'erased', text_body = '', html_body = '', reply_to = NULL WHERE to_email = u.email OR reply_to = u.email;
    UPDATE core."user" SET email = 'deleted+' || id || '@deleted.invalid', display_name = 'Deleted user', title = NULL,
      idp_subject = 'deleted:' || id, purged_at = now(), updated_at = now() WHERE id = u.id;
    INSERT INTO audit.events(action, actor_kind, target_kind, target_id, data) VALUES ('account.purged', 'system', 'user', u.id::text, '{}'::jsonb);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION core.purge_deleted_users(interval) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.purge_deleted_users(interval) TO app_auth;

RESET ROLE;
