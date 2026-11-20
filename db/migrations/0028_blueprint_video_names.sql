-- 0028 Name untitled videos. Link jobs never had a title, so History listed every one as "Untitled video".
-- From now on the worker names them on delivery (the blueprint's title, else the post's title) and people can rename.
-- This backfills existing untitled videos from their newest blueprint's title, skipping generic ones.
-- blueprint.video and blueprint.blueprint have FORCED row-level security (even for the owner), so the update runs
-- once per workspace inside that workspace's context.
SET ROLE aitherly_owner;

DO $$
DECLARE ws uuid;
BEGIN
  FOR ws IN SELECT id FROM core.workspace LOOP
    PERFORM set_config('app.workspace_id', ws::text, true);
    UPDATE blueprint.video v
       SET title = left(b.title, 200)
      FROM (SELECT DISTINCT ON (video_id) video_id, title FROM blueprint.blueprint ORDER BY video_id, created_at DESC) b
     WHERE b.video_id = v.id
       AND coalesce(btrim(v.title), '') = ''
       AND coalesce(btrim(b.title), '') NOT IN ('', 'Blueprint', 'Breakdown');
  END LOOP;
  PERFORM set_config('app.workspace_id', '', true);
END $$;

RESET ROLE;
