import type { Metadata } from "next";
import { can } from "@aitherly/core";
import { design } from "@aitherly/module-design";
import { buildEditorSrcdoc, newNonce, screenCss, ICONS } from "@aitherly/infra/render";
import { requireWorkspace, wsPage, wsTx } from "@/lib/server/auth";
import { Editor } from "./editor";

export const metadata: Metadata = { title: "Screen editor" };
export const dynamic = "force-dynamic";

export default async function ScreenEditor({ params }: { params: Promise<{ ws: string; spaceId: string; screenId: string }> }) {
  const { ws, spaceId, screenId } = await params;
  const { principal } = await requireWorkspace(ws);
  const { screen, system } = await wsPage(principal, "app_design", (tx) => design.getScreen(tx, screenId));
  const versions = await wsTx(principal, "app_design", (tx) => design.versions(tx, screenId));
  // A fresh nonce per page load: the frame accepts exactly one init carrying it.
  const nonce = newNonce();
  return (
    <Editor
      ws={ws}
      spaceId={spaceId}
      screen={{ id: screen.id, name: screen.name, html: screen.html ?? "", versionId: screen.current_version_id, versionNumber: screen.version_number, spaceName: screen.space_name, platform: screen.platform }}
      css={screenCss(system.tokens)}
      srcdoc={buildEditorSrcdoc(nonce)}
      nonce={nonce}
      versions={versions.map((v: any) => ({ id: v.id, number: v.number, source: v.source, note: v.note, created_at: v.created_at, author: v.author }))}
      icons={Object.keys(ICONS)}
      canWrite={can(principal, "design.write")}
      canRun={can(principal, "run.start")}
    />
  );
}
