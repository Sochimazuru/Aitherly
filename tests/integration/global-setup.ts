/** Creates a fresh aitherly_test database and applies every migration to it. */
import pg from "pg";
import { testEnv } from "./test-env";

export default async function setup() {
  Object.assign(process.env, testEnv());
  const owner = process.env.DATABASE_OWNER_URL!;
  const admin = new pg.Client(owner.replace(/\/aitherly_test$/, "/postgres"));
  await admin.connect();
  await admin.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'aitherly_test' AND pid <> pg_backend_pid()");
  await admin.query("DROP DATABASE IF EXISTS aitherly_test");
  await admin.query("CREATE DATABASE aitherly_test");
  await admin.end();
  const { migrate } = await import("../../db/migrate");
  await migrate({ quiet: true });
}
