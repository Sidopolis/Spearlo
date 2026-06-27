// The deterministic meal-planning engine. Pure functions, no I/O, fully testable.
// Given a PlanInput it produces a complete MealPlan: meals, grocery list,
// substitutions and a budget feasibility assessment.

import { RECIPES, SUBSTITUTION_RULES } from "./data";
import type {
  BudgetAssessment,
  Diet,
  GroceryItem,
  MealPlan,
  MealType,
  PlanInput,
  PlannedMeal,
  Recipe,
  Substitution,
} from "./types";

const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner"];

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

/** Deterministic PRNG so a given seed always yields the same plan. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Format cents as a human-readable dollar string. */
export function formatCents(cents: number): string {
  return `$${(Math.max(0, Math.round(cents)) / 100).toFixed(2)}`;
}

function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------------------
// Filtering & scaling
// ---------------------------------------------------------------------------

function matchesDiets(recipe: Recipe, diets: Diet[]): boolean {
  return diets.every((d) => recipe.diets.includes(d));
}

function isAvoided(recipe: Recipe, avoid: string[]): boolean {
  if (!avoid.length) return false;
  const hay = `${recipe.name} ${recipe.ingredients.map((i) => i.name).join(" ")}`.toLowerCase();
  return avoid.some((a) => a.trim() && hay.includes(a.trim().toLowerCase()));
}

/** Candidate recipes for a meal type, applying hard (diet/avoid) and soft (cuisine) filters. */
export function candidatesFor(type: MealType, input: PlanInput): Recipe[] {
  const diets = input.diets ?? [];
  const avoid = input.avoid ?? [];

  const hard = RECIPES.filter(
    (r) => r.mealType === type && matchesDiets(r, diets) && !isAvoided(r, avoid)
  );

  // Soft cuisine preference: keep cuisine matches if any exist, else fall back.
  const wantCuisine = input.cuisine?.trim().toLowerCase();
  if (wantCuisine && wantCuisine !== "any") {
    const byCuisine = hard.filter((r) => r.cuisine.toLowerCase() === wantCuisine);
    if (byCuisine.length) return byCuisine;
  }
  return hard;
}

function scaleMeal(recipe: Recipe, servings: number): PlannedMeal {
  const ingredients = recipe.ingredients.map((i) => ({
    ...i,
    quantity: Math.round(i.quantityPerServing * servings * 100) / 100,
    cost: Math.round(i.costPerServing * servings),
  }));
  const estimatedCost = ingredients.reduce((sum, i) => sum + i.cost, 0);
  return {
    id: uid("meal"),
    recipeId: recipe.id,
    mealType: recipe.mealType,
    name: recipe.name,
    description: recipe.description,
    cuisine: recipe.cuisine,
    timeMinutes: recipe.timeMinutes,
    diets: recipe.diets,
    servings,
    ingredients,
    steps: recipe.steps,
    estimatedCost,
    completed: false,
  };
}

function mealCost(recipe: Recipe, servings: number): number {
  return recipe.ingredients.reduce((s, i) => s + Math.round(i.costPerServing * servings), 0);
}

// ---------------------------------------------------------------------------
// Grocery list
// ---------------------------------------------------------------------------

export function buildGroceryList(meals: PlannedMeal[]): GroceryItem[] {
  const map = new Map<string, GroceryItem>();
  for (const meal of meals) {
    for (const ing of meal.ingredients) {
      const key = `${ing.name.toLowerCase()}|${ing.unit.toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.quantity = Math.round((existing.quantity + ing.quantity) * 100) / 100;
        existing.estimatedCost += ing.cost;
      } else {
        map.set(key, {
          id: uid("g"),
          name: ing.name,
          category: ing.category,
          quantity: ing.quantity,
          unit: ing.unit,
          estimatedCost: ing.cost,
          purchased: false,
        });
      }
    }
  }
  const categoryRank: Record<GroceryItem["category"], number> = {
    produce: 0,
    meat: 1,
    seafood: 2,
    dairy: 3,
    bakery: 4,
    pantry: 5,
    frozen: 6,
    spices: 7,
    other: 8,
  };
  return Array.from(map.values()).sort(
    (a, b) => categoryRank[a.category] - categoryRank[b.category] || a.name.localeCompare(b.name)
  );
}

// ---------------------------------------------------------------------------
// Substitutions
// ---------------------------------------------------------------------------

export function buildSubstitutions(
  meals: PlannedMeal[],
  input: PlanInput,
  overBudget: boolean
): Substitution[] {
  // Aggregate ingredient cost across the whole plan so deltas are plan-wide.
  const costByIngredient = new Map<string, number>();
  for (const meal of meals) {
    for (const ing of meal.ingredients) {
      const k = ing.name.toLowerCase();
      costByIngredient.set(k, (costByIngredient.get(k) ?? 0) + ing.cost);
    }
  }

  const results: Substitution[] = [];
  const seen = new Set<string>();
  const userDiets = new Set(input.diets ?? []);

  for (const rule of SUBSTITUTION_RULES) {
    // Find a present ingredient that contains the rule keyword.
    const hit = [...costByIngredient.keys()].find((name) => name.includes(rule.match));
    if (!hit) continue;
    const dedupeKey = `${hit}->${rule.replacement}`;
    if (seen.has(dedupeKey)) continue;

    const origCost = costByIngredient.get(hit) ?? 0;
    const newCost = Math.round(origCost * rule.costFactor);
    const costDeltaCents = origCost - newCost; // positive = savings

    const dietRelevant = rule.diets.some((d) => userDiets.has(d));
    const moneySaver = costDeltaCents > 0;

    // Surface a substitution if it saves money, or unlocks a diet the user wants.
    if (!moneySaver && !dietRelevant) continue;

    seen.add(dedupeKey);
    results.push({
      original: titleCase(hit),
      replacement: rule.replacement,
      reason: rule.reason,
      costDeltaCents,
      dietTags: rule.diets,
    });
  }

  // Money-savers first when over budget, otherwise diet-relevant first.
  results.sort((a, b) => {
    if (overBudget) return b.costDeltaCents - a.costDeltaCents;
    const aDiet = a.dietTags.some((d) => userDiets.has(d)) ? 1 : 0;
    const bDiet = b.dietTags.some((d) => userDiets.has(d)) ? 1 : 0;
    return bDiet - aDiet || b.costDeltaCents - a.costDeltaCents;
  });

  return results.slice(0, 8);
}

// ---------------------------------------------------------------------------
// Budget feasibility
// ---------------------------------------------------------------------------

export function assessBudget(
  totalCostCents: number,
  input: PlanInput,
  substitutions: Substitution[]
): BudgetAssessment {
  const { budgetMinCents, budgetMaxCents } = input;
  let status: BudgetAssessment["status"];
  let feasibilityScore: number;
  let message: string;

  if (totalCostCents > budgetMaxCents) {
    status = "over";
    feasibilityScore = budgetMaxCents > 0 ? Math.max(0, Math.round((budgetMaxCents / totalCostCents) * 100)) : 0;
    const over = formatCents(totalCostCents - budgetMaxCents);
    message = `This plan is ${over} over your max budget. Apply a few swaps below to bring it down.`;
  } else if (totalCostCents < budgetMinCents) {
    status = "under";
    feasibilityScore = 100;
    message = `Comfortably under budget — you have ${formatCents(budgetMinCents - totalCostCents)} of headroom to upgrade a meal.`;
  } else {
    status = "within";
    feasibilityScore = 100;
    message = `Nicely within budget at ${formatCents(totalCostCents)} for the day.`;
  }

  const savingTips = substitutions
    .filter((s) => s.costDeltaCents > 0)
    .slice(0, 3)
    .map((s) => `Swap ${s.original} → ${s.replacement} to save ${formatCents(s.costDeltaCents)}.`);

  return {
    status,
    totalCostCents,
    budgetMinCents,
    budgetMaxCents,
    feasibilityScore,
    message,
    savingTips,
  };
}

// ---------------------------------------------------------------------------
// Plan generation
// ---------------------------------------------------------------------------

function pickInitial(input: PlanInput, rng: () => number): Record<MealType, Recipe> {
  const picks = {} as Record<MealType, Recipe>;
  for (const type of MEAL_ORDER) {
    const candidates = candidatesFor(type, input);
    if (!candidates.length) {
      throw new Error(`No recipes match the selected preferences for ${type}.`);
    }
    picks[type] = candidates[Math.floor(rng() * candidates.length)];
  }
  return picks;
}

/** Greedy budget optimiser: swap the priciest meal for a cheaper option until it fits. */
function optimiseForBudget(
  picks: Record<MealType, Recipe>,
  input: PlanInput
): Record<MealType, Recipe> {
  const servings = input.numberOfPeople;
  const result = { ...picks };

  for (let guard = 0; guard < 12; guard++) {
    const total = MEAL_ORDER.reduce((s, t) => s + mealCost(result[t], servings), 0);
    if (total <= input.budgetMaxCents) break;

    // Find the meal with the largest possible saving by swapping to its cheapest candidate.
    let bestType: MealType | null = null;
    let bestSaving = 0;
    let bestRecipe: Recipe | null = null;

    for (const type of MEAL_ORDER) {
      const current = result[type];
      const cheapest = candidatesFor(type, input)
        .filter((r) => r.id !== current.id)
        .sort((a, b) => mealCost(a, servings) - mealCost(b, servings))[0];
      if (!cheapest) continue;
      const saving = mealCost(current, servings) - mealCost(cheapest, servings);
      if (saving > bestSaving) {
        bestSaving = saving;
        bestType = type;
        bestRecipe = cheapest;
      }
    }

    if (!bestType || !bestRecipe || bestSaving <= 0) break;
    result[bestType] = bestRecipe;
  }

  return result;
}

export interface GenerateOptions {
  seed?: number;
  /** Skip the budget optimiser (useful for "surprise me" variety). */
  ignoreBudget?: boolean;
}

/** Assemble a full plan (meals + grocery + substitutions + budget) from chosen recipes. */
export function planFromRecipes(
  recipes: Recipe[],
  input: PlanInput,
  source: "local" | "ai" = "local"
): MealPlan {
  const meals = recipes.map((r) => scaleMeal(r, input.numberOfPeople));
  const grocery = buildGroceryList(meals);
  const total = meals.reduce((s, m) => s + m.estimatedCost, 0);
  const overBudget = total > input.budgetMaxCents;
  const substitutions = buildSubstitutions(meals, input, overBudget);
  const budget = assessBudget(total, input, substitutions);
  return {
    id: uid("plan"),
    createdAt: Date.now(),
    input,
    meals,
    grocery,
    substitutions,
    budget,
    source,
  };
}

export function generatePlan(input: PlanInput, options: GenerateOptions = {}): MealPlan {
  const seed = options.seed ?? Math.floor(Math.random() * 1e9);
  const rng = mulberry32(seed);

  let picks = pickInitial(input, rng);
  if (!options.ignoreBudget) {
    picks = optimiseForBudget(picks, input);
  }

  return planFromRecipes(
    MEAL_ORDER.map((t) => picks[t]),
    input,
    "local"
  );
}

/** Recompute grocery/budget/substitutions after meals change (e.g. single-meal swap). */
export function recompute(plan: MealPlan): MealPlan {
  const grocery = buildGroceryList(plan.meals).map((g) => {
    const prev = plan.grocery.find((p) => p.name === g.name && p.unit === g.unit);
    return prev ? { ...g, purchased: prev.purchased } : g;
  });
  const total = plan.meals.reduce((s, m) => s + m.estimatedCost, 0);
  const overBudget = total > plan.input.budgetMaxCents;
  const substitutions = buildSubstitutions(plan.meals, plan.input, overBudget);
  const budget = assessBudget(total, plan.input, substitutions);
  return { ...plan, grocery, substitutions, budget };
}

/** Swap a single meal for a different recipe of the same type. */
export function regenerateMeal(plan: MealPlan, mealId: string): MealPlan {
  const target = plan.meals.find((m) => m.id === mealId);
  if (!target) return plan;
  const candidates = candidatesFor(target.mealType, plan.input).filter(
    (r) => r.id !== target.recipeId
  );
  if (!candidates.length) return plan;
  const next = candidates[Math.floor(Math.random() * candidates.length)];
  const replacement = scaleMeal(next, plan.input.numberOfPeople);
  const meals = plan.meals.map((m) => (m.id === mealId ? replacement : m));
  return recompute({ ...plan, meals });
}

// ---------------------------------------------------------------------------
// Natural-language regeneration
// ---------------------------------------------------------------------------

const CUISINES = ["italian", "indian", "mexican", "chinese", "japanese", "mediterranean", "american"];

const DIET_PHRASES: Array<{ re: RegExp; diet: Diet }> = [
  { re: /\bvegan\b/, diet: "vegan" },
  { re: /\bvegetarian\b|\bveggie\b/, diet: "vegetarian" },
  { re: /\bgluten[\s-]?free\b/, diet: "gluten-free" },
  { re: /\bdairy[\s-]?free\b/, diet: "dairy-free" },
  { re: /\bnut[\s-]?free\b/, diet: "nut-free" },
  { re: /\bpescatarian\b/, diet: "pescatarian" },
  { re: /\bhalal\b/, diet: "halal" },
];

export interface ParsedConstraint {
  diets: Diet[];
  avoid: string[];
  cuisine?: string;
  cheaper: boolean;
  quicker: boolean;
}

/** Turn free text like "make it cheaper and vegetarian, no mushrooms" into a structured patch. */
export function parseConstraints(text: string): ParsedConstraint {
  const t = ` ${text.toLowerCase()} `;
  const diets: Diet[] = [];
  for (const { re, diet } of DIET_PHRASES) {
    if (re.test(t)) diets.push(diet);
  }

  const avoid: string[] = [];
  const avoidRe = /(?:\bno\b|\bwithout\b|\bavoid\b|\bskip\b)\s+([a-z][a-z\s]*?)(?:,|\.|;|\band\b|$)/g;
  let m: RegExpExecArray | null;
  while ((m = avoidRe.exec(t)) !== null) {
    const term = m[1].trim();
    // Don't treat diet phrases like "no dairy" as an avoid keyword (handled above).
    if (term && !["dairy", "gluten", "nuts", "nut", "meat-free"].includes(term)) {
      avoid.push(term.split(" ")[0]);
    }
  }
  if (/\bno dairy\b/.test(t) && !diets.includes("dairy-free")) diets.push("dairy-free");
  if (/\bno meat\b|\bmeat[\s-]?free\b/.test(t) && !diets.includes("vegetarian")) diets.push("vegetarian");

  const cuisine = CUISINES.find((c) => t.includes(c));
  const cheaper = /\bcheaper\b|\bbudget\b|\bsave\b|\bless expensive\b|\baffordable\b/.test(t);
  const quicker = /\bquick\b|\bquicker\b|\bfast\b|\bfaster\b|\b15 min\b/.test(t);

  return { diets, avoid, cuisine, cheaper, quicker };
}

/** Regenerate the whole plan from a natural-language instruction, preserving identity. */
export function regenerateFromText(plan: MealPlan, text: string): MealPlan {
  const parsed = parseConstraints(text);

  const input: PlanInput = {
    ...plan.input,
    diets: Array.from(new Set([...(plan.input.diets ?? []), ...parsed.diets])),
    avoid: Array.from(new Set([...(plan.input.avoid ?? []), ...parsed.avoid])),
    cuisine: parsed.cuisine ?? plan.input.cuisine,
    time: parsed.quicker ? "quick" : plan.input.time,
  };

  if (parsed.cheaper) {
    // Tighten the ceiling so the optimiser hunts for a cheaper combination.
    input.budgetMaxCents = Math.max(
      Math.round(plan.input.budgetMinCents * 0.9),
      Math.round(plan.budget.totalCostCents * 0.8)
    );
  }

  const next = generatePlan(input, { seed: Math.floor(Math.random() * 1e9) });
  // Restore the user's real budget ceiling for display after a "cheaper" run.
  if (parsed.cheaper) {
    next.input.budgetMaxCents = plan.input.budgetMaxCents;
    return recompute(next);
  }
  return { ...next, id: next.id };
}
