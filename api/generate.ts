import type { VercelRequest, VercelResponse } from "@vercel/node";
import { planFromRecipes } from "../client/src/lib/meal/engine";
import type { PlanInput, Recipe } from "../client/src/lib/meal/types";

/**
 * Optional AI meal generation. When OPENAI_API_KEY is set, an LLM picks creative
 * recipes that respect the user's constraints; the deterministic engine then
 * assembles the grocery list, substitutions and budget assessment so the output
 * shape is identical to the offline path. Without a key it returns 501 and the
 * client falls back to the local engine — the app always works.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method-not-allowed" });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(501).json({ error: "ai-unavailable", message: "OPENAI_API_KEY not set." });
  }

  const input = (req.body?.input ?? req.body) as PlanInput | undefined;
  if (!input || typeof input.numberOfPeople !== "number") {
    return res.status(400).json({ error: "invalid-input" });
  }

  const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

  const prompt = buildPrompt(input);

  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.8,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are a meal-planning chef. Respond ONLY with valid JSON. All costs are integer US cents PER SERVING.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!resp.ok) {
      return res.status(502).json({ error: "ai-upstream", status: resp.status });
    }

    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) return res.status(502).json({ error: "ai-empty" });

    const parsed = JSON.parse(content) as { recipes?: unknown };
    const recipes = normaliseRecipes(parsed.recipes);
    if (recipes.length < 3) return res.status(502).json({ error: "ai-incomplete" });

    const plan = planFromRecipes(recipes.slice(0, 3), input, "ai");
    return res.status(200).json(plan);
  } catch (err) {
    return res.status(502).json({ error: "ai-failed", message: String(err) });
  }
}

function buildPrompt(input: PlanInput): string {
  const diets = input.diets?.length ? input.diets.join(", ") : "none";
  const avoid = input.avoid?.length ? input.avoid.join(", ") : "none";
  const time =
    input.time === "quick" ? "15-20 min" : input.time === "moderate" ? "20-40 min" : "40+ min";
  return `Create a one-day meal plan: one breakfast, one lunch, one dinner for ${input.numberOfPeople} people.
Daily budget: ${(input.budgetMinCents / 100).toFixed(2)}-${(input.budgetMaxCents / 100).toFixed(2)} USD.
Dietary requirements: ${diets}. Avoid: ${avoid}. Cuisine preference: ${input.cuisine ?? "any"}. Time per meal: ${time}.

Return JSON exactly like:
{"recipes":[{"name":"...","mealType":"breakfast","description":"...","cuisine":"...","timeMinutes":15,"diets":["vegetarian"],"steps":["..."],"ingredients":[{"name":"Oats","quantityPerServing":0.5,"unit":"cup","category":"pantry","costPerServing":25}]}]}
category must be one of: produce, meat, seafood, dairy, bakery, pantry, frozen, spices, other.
mealType must be breakfast, lunch, dinner (exactly one of each). costPerServing is integer cents.`;
}

const CATEGORIES = ["produce", "meat", "seafood", "dairy", "bakery", "pantry", "frozen", "spices", "other"];

function normaliseRecipes(raw: unknown): Recipe[] {
  if (!Array.isArray(raw)) return [];
  const out: Recipe[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const mealType = String(o.mealType);
    if (!["breakfast", "lunch", "dinner"].includes(mealType)) continue;
    const ingredients = Array.isArray(o.ingredients)
      ? (o.ingredients as Record<string, unknown>[])
          .map((i) => ({
            name: String(i.name ?? "Ingredient"),
            quantityPerServing: Number(i.quantityPerServing ?? 1) || 1,
            unit: String(i.unit ?? "unit"),
            category: (CATEGORIES.includes(String(i.category)) ? String(i.category) : "other") as Recipe["ingredients"][number]["category"],
            costPerServing: Math.max(0, Math.round(Number(i.costPerServing ?? 0))),
          }))
          .filter((i) => i.name)
      : [];
    if (!ingredients.length) continue;
    out.push({
      id: `ai_${mealType}_${Math.random().toString(36).slice(2, 8)}`,
      name: String(o.name ?? "AI Meal"),
      mealType: mealType as Recipe["mealType"],
      description: String(o.description ?? ""),
      cuisine: String(o.cuisine ?? "AI"),
      timeMinutes: Math.max(1, Math.round(Number(o.timeMinutes ?? 20))),
      diets: Array.isArray(o.diets) ? (o.diets as string[]).map(String) as Recipe["diets"] : [],
      ingredients,
      steps: Array.isArray(o.steps) ? (o.steps as unknown[]).map(String) : [],
    });
  }
  // Keep exactly one of each meal type when possible.
  const byType = new Map<string, Recipe>();
  for (const r of out) if (!byType.has(r.mealType)) byType.set(r.mealType, r);
  return ["breakfast", "lunch", "dinner"]
    .map((t) => byType.get(t))
    .filter((r): r is Recipe => Boolean(r));
}
