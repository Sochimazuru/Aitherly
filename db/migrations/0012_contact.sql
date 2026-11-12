-- 0012 Public contact form. Messages are stored locally only: no email is sent.
-- Not tenant data. Writable only through core.submit_contact, which validates,
-- rate-limits per address and globally, and never exposes stored rows to the caller.
SET ROLE aitherly_owner;

CREATE TABLE core.contact_message (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  email       text NOT NULL CHECK (length(email) <= 254),
  company     text CHECK (company IS NULL OR length(company) <= 160),
  topic       text NOT NULL CHECK (topic IN ('general','demo','pricing','partnership','support','press')),
  message     text NOT NULL CHECK (length(message) BETWEEN 10 AND 4000),
  consent     boolean NOT NULL CHECK (consent),
  status      text NOT NULL DEFAULT 'new' CHECK (status IN ('new','read','archived')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contact_message_email_idx ON core.contact_message (email, created_at DESC);
CREATE INDEX contact_message_created_idx ON core.contact_message (created_at DESC);
ALTER TABLE core.contact_message ENABLE ROW LEVEL SECURITY;
-- No policies: no module role can read or write rows directly.

-- Returns 'ok', 'invalid' or 'rate_limited'.
CREATE FUNCTION core.submit_contact(p_name text, p_email text, p_company text, p_topic text, p_message text, p_consent boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE e text := lower(trim(coalesce(p_email, '')));
BEGIN
  IF NOT coalesce(p_consent, false) THEN RETURN 'invalid'; END IF;
  IF e !~* '^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,24}$' THEN RETURN 'invalid'; END IF;
  IF length(trim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 120 THEN RETURN 'invalid'; END IF;
  IF length(trim(coalesce(p_message, ''))) NOT BETWEEN 10 AND 4000 THEN RETURN 'invalid'; END IF;
  IF p_topic NOT IN ('general','demo','pricing','partnership','support','press') THEN RETURN 'invalid'; END IF;
  IF (SELECT count(*) FROM core.contact_message WHERE email = e AND created_at > now() - interval '1 hour') >= 3 THEN RETURN 'rate_limited'; END IF;
  IF (SELECT count(*) FROM core.contact_message WHERE created_at > now() - interval '1 hour') >= 200 THEN RETURN 'rate_limited'; END IF;
  INSERT INTO core.contact_message(name, email, company, topic, message, consent)
  VALUES (trim(p_name), e, nullif(trim(left(coalesce(p_company, ''), 160)), ''), p_topic, trim(p_message), true);
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION core.submit_contact(text, text, text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.submit_contact(text, text, text, text, text, boolean) TO app_core;

RESET ROLE;
