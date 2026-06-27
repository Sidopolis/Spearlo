import { getDeviceId } from "./device";
import { generatePlan } from "./meal/engine";
import type { MealPlan, PlanInput } from "./meal/types";

/**
 * Generate a plan. Tries the server AI route first (active only when the deploy
 * has OPENAI_API_KEY); on any failure — including no key, offline, or local dev
 * without serverless — it falls back to the deterministic local engine so a plan
 * is ALWAYS produced.
 */
export async function generateMealPlan(input: PlanInput): Promise<MealPlan> {
  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": getDeviceId() },
      body: JSON.stringify({ input }),
    });
    if (res.ok && (res.headers.get("content-type") ?? "").includes("application/json")) {
      const plan = (await res.json()) as MealPlan;
      if (plan?.meals?.length === 3) return plan;
    }
  } catch {
    /* fall through to local engine */
  }
  return generatePlan(input);
}
