import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../../db/schema";

let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

/**
 * Returns a Drizzle client backed by Neon, or null when no DATABASE_URL is set.
 * A null return signals callers to respond 501 so the client falls back to
 * localStorage — the app keeps working with zero backend configuration.
 */
export function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!_db) {
    const sql = neon(url);
    _db = drizzle(sql, { schema });
  }
  return _db;
}

export { schema };

export function getDeviceId(req: { headers: Record<string, unknown> }): string {
  const raw = req.headers["x-device-id"];
  return typeof raw === "string" ? raw : Array.isArray(raw) ? String(raw[0]) : "";
}
