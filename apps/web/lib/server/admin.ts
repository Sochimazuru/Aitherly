import "server-only";
import { notFound } from "next/navigation";
import { requireAdmin } from "@aitherly/core";
import { getUser } from "./auth";

/** Admin pages: a non-admin (or signed-out visitor) gets a 404 so the area is not revealed. */
export async function adminPage() {
  const user = await getUser();
  if (!user) notFound();
  try { return await requireAdmin(user.user_id); } catch { notFound(); }
}
