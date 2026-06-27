import { describe, expect, it } from "vitest";
import {
  assessBudget,
  buildGroceryList,
  buildSubstitutions,
  candidatesFor,
  formatCents,
  generatePlan,
  parseConstraints,
  regenerateFromText,
  regenerateMeal,
} from "./engine";
import type { PlanInput } from "./types";

const baseInput: PlanInput = {
  numberOfPeople: 2,
  budgetMinCents: 1000,
  budgetMaxCents: 4000,
  time: "moderate",
  diets: [],
  avoid: [],
};

describe("formatCents", () => {
  it("formats cents into dollars", () => {
    expect(formatCents(0)).toBe("$0.00");
    expect(formatCents(1599)).toBe("$15.99");
    expect(formatCents(-50)).toBe("$0.00");
  });
});

describe("candidatesFor", () => {
  it("returns recipes of the requested meal type only", () => {
    const c = candidatesFor("breakfast", baseInput);
    expect(c.length).toBeGreaterThan(0);
    expect(c.every((r) => r.mealType === "breakfast")).toBe(true);
  });

  it("respects diet restrictions", () => {
    const vegan = candidatesFor("dinner", { ...baseInput, diets: ["vegan"] });
    expect(vegan.length).toBeGreaterThan(0);
    expect(vegan.every((r) => r.diets.includes("vegan"))).toBe(true);
  });

  it("excludes avoided ingredients", () => {
    const noChicken = candidatesFor("dinner", { ...baseInput, avoid: ["chicken"] });
    expect(
      noChicken.every(
        (r) => !r.ingredients.some((i) => i.name.toLowerCase().includes("chicken"))
      )
    ).toBe(true);
  });
});

describe("generatePlan", () => {
  it("produces breakfast, lunch and dinner", () => {
    const plan = generatePlan(baseInput, { seed: 42 });
    const types = plan.meals.map((m) => m.mealType).sort();
    expect(types).toEqual(["breakfast", "dinner", "lunch"]);
  });

  it("is deterministic for a given seed", () => {
    const a = generatePlan(baseInput, { seed: 7 });
    const b = generatePlan(baseInput, { seed: 7 });
    expect(a.meals.map((m) => m.recipeId)).toEqual(b.meals.map((m) => m.recipeId));
  });

  it("scales ingredient quantities and cost by number of people", () => {
    // High ceiling so the budget optimiser never swaps recipes between the two runs.
    const big = { ...baseInput, budgetMaxCents: 1000000 };
    const one = generatePlan({ ...big, numberOfPeople: 1 }, { seed: 5 });
    const four = generatePlan({ ...big, numberOfPeople: 4 }, { seed: 5 });
    expect(four.meals[0].recipeId).toBe(one.meals[0].recipeId);
    expect(four.meals[0].estimatedCost).toBe(one.meals[0].estimatedCost * 4);
  });

  it("respects diet across all generated meals", () => {
    const plan = generatePlan({ ...baseInput, diets: ["vegan"] }, { seed: 3 });
    expect(plan.meals.every((m) => m.diets.includes("vegan"))).toBe(true);
  });

  it("tries to bring an unrealistic budget down via swaps", () => {
    const tight = generatePlan({ ...baseInput, budgetMaxCents: 800 }, { seed: 9 });
    const loose = generatePlan({ ...baseInput, budgetMaxCents: 100000 }, { seed: 9, ignoreBudget: true });
    expect(tight.budget.totalCostCents).toBeLessThanOrEqual(loose.budget.totalCostCents);
  });
});

describe("buildGroceryList", () => {
  it("aggregates duplicate ingredients across meals", () => {
    const plan = generatePlan(baseInput, { seed: 11 });
    const list = buildGroceryList(plan.meals);
    const names = list.map((i) => `${i.name.toLowerCase()}|${i.unit.toLowerCase()}`);
    expect(new Set(names).size).toBe(names.length); // no duplicates
  });

  it("sums grocery cost close to total meal cost", () => {
    const plan = generatePlan(baseInput, { seed: 12 });
    const groceryTotal = plan.grocery.reduce((s, g) => s + g.estimatedCost, 0);
    const mealsTotal = plan.meals.reduce((s, m) => s + m.estimatedCost, 0);
    expect(groceryTotal).toBe(mealsTotal);
  });
});

describe("assessBudget", () => {
  it("flags over-budget plans", () => {
    const b = assessBudget(5000, baseInput, []);
    expect(b.status).toBe("over");
    expect(b.feasibilityScore).toBeLessThan(100);
  });

  it("marks within-budget plans as feasible", () => {
    const b = assessBudget(3000, baseInput, []);
    expect(b.status).toBe("within");
    expect(b.feasibilityScore).toBe(100);
  });

  it("detects under-budget plans", () => {
    const b = assessBudget(500, baseInput, []);
    expect(b.status).toBe("under");
  });
});

describe("buildSubstitutions", () => {
  it("offers money-saving swaps when over budget", () => {
    const plan = generatePlan({ ...baseInput, diets: [], budgetMaxCents: 100000 }, { seed: 1 });
    const subs = buildSubstitutions(plan.meals, plan.input, true);
    expect(subs.length).toBeGreaterThan(0);
  });
});

describe("parseConstraints", () => {
  it("extracts diets, cuisine and flags", () => {
    const p = parseConstraints("make it cheaper and vegan, no mushrooms, italian please");
    expect(p.cheaper).toBe(true);
    expect(p.diets).toContain("vegan");
    expect(p.cuisine).toBe("italian");
    expect(p.avoid).toContain("mushrooms");
  });

  it("treats 'no dairy' as a diet, not an avoid keyword", () => {
    const p = parseConstraints("no dairy");
    expect(p.diets).toContain("dairy-free");
    expect(p.avoid).not.toContain("dairy");
  });

  it("detects quick requests", () => {
    expect(parseConstraints("something quick tonight").quicker).toBe(true);
  });
});

describe("regenerateFromText", () => {
  it("applies a vegetarian constraint to every meal", () => {
    const plan = generatePlan(baseInput, { seed: 2 });
    const veg = regenerateFromText(plan, "make it vegetarian");
    expect(veg.meals.every((m) => m.diets.includes("vegetarian"))).toBe(true);
  });

  it("keeps the requested budget ceiling after a cheaper request", () => {
    const plan = generatePlan(baseInput, { seed: 4 });
    const cheaper = regenerateFromText(plan, "make it cheaper");
    expect(cheaper.input.budgetMaxCents).toBe(baseInput.budgetMaxCents);
  });
});

describe("regenerateMeal", () => {
  it("replaces a single meal with a different recipe of the same type", () => {
    const plan = generatePlan(baseInput, { seed: 6 });
    const target = plan.meals[1];
    const updated = regenerateMeal(plan, target.id);
    const newMeal = updated.meals.find((m) => m.mealType === target.mealType)!;
    expect(newMeal.mealType).toBe(target.mealType);
    expect(newMeal.recipeId).not.toBe(target.recipeId);
  });
});
