import type { WorkspaceRole } from "@aitherly/contracts";
import { AppError } from "./errors";

export type Action =
  | "workspace.read" | "workspace.update" | "members.invite" | "members.manage"
  | "billing.read" | "billing.manage" | "project.read" | "project.write"
  | "run.start" | "run.cancel" | "approval.decide" | "ai.manage"
  | "design.write" | "founder.write" | "growth.write" | "growth.publish" | "audit.read";

const READ: Action[] = ["workspace.read", "billing.read", "project.read", "audit.read"];
const MEMBER: Action[] = [...READ, "project.write", "run.start", "run.cancel", "design.write", "founder.write", "growth.write"];
const ADMIN: Action[] = [...MEMBER, "workspace.update", "members.invite", "approval.decide", "ai.manage", "growth.publish"];
const OWNER: Action[] = [...ADMIN, "members.manage", "billing.manage"];

/** Policy table: action × role. Deny by default. */
export const POLICY: Record<WorkspaceRole, ReadonlySet<Action>> = {
  owner: new Set(OWNER),
  admin: new Set(ADMIN),
  member: new Set(MEMBER),
  viewer: new Set(READ),
};

export interface Principal {
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
}

export function can(p: Principal, action: Action): boolean {
  return POLICY[p.role]?.has(action) ?? false;
}

export function assertCan(p: Principal, action: Action) {
  if (!can(p, action)) throw new AppError("forbidden", `Your role (${p.role}) cannot perform ${action}`);
}

export const ROLE_LABEL: Record<WorkspaceRole, string> = { owner: "Owner", admin: "Admin", member: "Member", viewer: "Viewer" };
