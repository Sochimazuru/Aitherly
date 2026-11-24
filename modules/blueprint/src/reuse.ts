/**
 * Can a new run reuse a video the workspace already has? Uploads are deleted once their job is delivered (storage
 * budget), so a delivered upload's file is gone; a link can always be downloaded again.
 */
export function reuseBlocked(v: { source_kind: string; upload_path: string | null }): string | null {
  if (v.source_kind === "upload" && !v.upload_path) return "We don't keep uploaded files after a breakdown. Upload the video again to make the full blueprint.";
  return null;
}
