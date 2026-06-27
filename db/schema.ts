import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * A saved meal plan. The full MealPlan object is stored as JSONB (`data`) so the
 * engine can evolve without migrations, while a few columns are promoted for
 * indexing/sorting and to scope rows to an anonymous device (no login required).
 */
export const plans = pgTable(
  "plans",
  {
    id: text("id").primaryKey(),
    deviceId: text("device_id").notNull(),
    source: text("source").notNull().default("local"),
    totalCostCents: integer("total_cost_cents").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    data: jsonb("data").notNull(),
  },
  (t) => ({
    deviceIdx: index("plans_device_idx").on(t.deviceId),
    createdIdx: index("plans_created_idx").on(t.createdAt),
  })
);

export type PlanRow = typeof plans.$inferSelect;
export type InsertPlanRow = typeof plans.$inferInsert;
