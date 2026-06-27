import type { VercelRequest, VercelResponse } from "@vercel/node";
import { desc, eq } from "drizzle-orm";
import { getDb, getDeviceId, schema } from "../_lib/db";

/** GET /api/plans → list this device's saved plans. POST /api/plans → upsert a plan. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const db = getDb();
  if (!db) {
    return res.status(501).json({ error: "no-database", message: "DATABASE_URL not configured." });
  }

  const deviceId = getDeviceId(req);
  if (!deviceId) return res.status(400).json({ error: "missing-device-id" });

  if (req.method === "GET") {
    const rows = await db
      .select()
      .from(schema.plans)
      .where(eq(schema.plans.deviceId, deviceId))
      .orderBy(desc(schema.plans.createdAt))
      .limit(50);
    return res.status(200).json(rows.map((r) => r.data));
  }

  if (req.method === "POST") {
    const body = (req.body ?? {}) as { plan?: Record<string, unknown> };
    const plan = (body.plan ?? req.body) as Record<string, unknown> | undefined;
    if (!plan || typeof plan.id !== "string") {
      return res.status(400).json({ error: "invalid-plan" });
    }
    const total =
      (plan.budget as { totalCostCents?: number } | undefined)?.totalCostCents ?? 0;

    await db
      .insert(schema.plans)
      .values({
        id: plan.id,
        deviceId,
        source: (plan.source as string) ?? "local",
        totalCostCents: total,
        data: plan,
      })
      .onConflictDoUpdate({
        target: schema.plans.id,
        set: { data: plan, totalCostCents: total, updatedAt: new Date() },
        setWhere: eq(schema.plans.deviceId, deviceId),
      });

    return res.status(200).json({ ok: true });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "method-not-allowed" });
}
