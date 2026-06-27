import type { VercelRequest, VercelResponse } from "@vercel/node";
import { and, eq } from "drizzle-orm";
import { getDb, getDeviceId, schema } from "../_lib/db";

/** GET / PATCH / DELETE a single plan, always scoped to the requesting device. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const db = getDb();
  if (!db) {
    return res.status(501).json({ error: "no-database", message: "DATABASE_URL not configured." });
  }

  const deviceId = getDeviceId(req);
  if (!deviceId) return res.status(400).json({ error: "missing-device-id" });

  const id = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  if (!id) return res.status(400).json({ error: "missing-id" });

  const owner = and(eq(schema.plans.id, id), eq(schema.plans.deviceId, deviceId));

  if (req.method === "GET") {
    const rows = await db.select().from(schema.plans).where(owner).limit(1);
    if (!rows.length) return res.status(404).json({ error: "not-found" });
    return res.status(200).json(rows[0].data);
  }

  if (req.method === "PATCH") {
    const body = (req.body ?? {}) as { plan?: Record<string, unknown> };
    const plan = (body.plan ?? req.body) as Record<string, unknown> | undefined;
    if (!plan || typeof plan.id !== "string") {
      return res.status(400).json({ error: "invalid-plan" });
    }
    const total =
      (plan.budget as { totalCostCents?: number } | undefined)?.totalCostCents ?? 0;
    await db
      .update(schema.plans)
      .set({ data: plan, totalCostCents: total, updatedAt: new Date() })
      .where(owner);
    return res.status(200).json({ ok: true });
  }

  if (req.method === "DELETE") {
    await db.delete(schema.plans).where(owner);
    return res.status(200).json({ ok: true });
  }

  res.setHeader("Allow", "GET, PATCH, DELETE");
  return res.status(405).json({ error: "method-not-allowed" });
}
