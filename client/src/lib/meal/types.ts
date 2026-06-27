// Core domain types for Spearlo's meal-planning engine.
// All monetary values are stored in cents (integers) to avoid float drift.

export type MealType = "breakfast" | "lunch" | "dinner";

export type GroceryCategory =
  | "produce"
  | "meat"
  | "seafood"
  | "dairy"
  | "bakery"
  | "pantry"
  | "frozen"
  | "spices"
  | "other";

export type Diet =
  | "vegetarian"
  | "vegan"
  | "gluten-free"
  | "dairy-free"
  | "nut-free"
  | "halal"
  | "pescatarian";

export type TimeBudget = "quick" | "moderate" | "plenty";

/** A single ingredient line within a recipe (quantities are per-serving). */
export interface Ingredient {
  name: string;
  /** Amount required for ONE serving. Scaled by number of people at plan time. */
  quantityPerServing: number;
  unit: string;
  category: GroceryCategory;
  /** Cost for ONE serving's worth of this ingredient, in cents. */
  costPerServing: number;
}

/** A recipe in the local cookbook database. */
export interface Recipe {
  id: string;
  name: string;
  mealType: MealType;
  description: string;
  cuisine: string;
  /** Prep + cook time in minutes (for ~2 servings). */
  timeMinutes: number;
  diets: Diet[];
  ingredients: Ingredient[];
  steps: string[];
}

/** A meal materialised for a specific plan (scaled to the household). */
export interface PlannedMeal {
  id: string;
  recipeId: string;
  mealType: MealType;
  name: string;
  description: string;
  cuisine: string;
  timeMinutes: number;
  diets: Diet[];
  servings: number;
  /** Scaled ingredients for the whole household. */
  ingredients: Array<Ingredient & { quantity: number; cost: number }>;
  steps: string[];
  /** Total estimated cost for this meal, in cents. */
  estimatedCost: number;
  completed: boolean;
}

export interface GroceryItem {
  id: string;
  name: string;
  category: GroceryCategory;
  quantity: number;
  unit: string;
  estimatedCost: number;
  purchased: boolean;
}

export interface Substitution {
  /** Ingredient being replaced. */
  original: string;
  replacement: string;
  reason: string;
  /** Positive = saves money, negative = costs more (cents, for the whole plan). */
  costDeltaCents: number;
  dietTags: Diet[];
}

export type BudgetStatus = "under" | "within" | "over";

export interface BudgetAssessment {
  status: BudgetStatus;
  totalCostCents: number;
  budgetMinCents: number;
  budgetMaxCents: number;
  /** 0-100, how comfortably the plan fits the budget. */
  feasibilityScore: number;
  message: string;
  /** Money-saving moves if the plan is over budget (cents saved). */
  savingTips: string[];
}

export interface PlanInput {
  numberOfPeople: number;
  budgetMinCents: number;
  budgetMaxCents: number;
  time: TimeBudget;
  diets: Diet[];
  /** Optional cuisine preference (e.g. "Italian"); empty = any. */
  cuisine?: string;
  /** Ingredients/foods to avoid, lowercased keywords. */
  avoid?: string[];
}

export interface MealPlan {
  id: string;
  createdAt: number;
  input: PlanInput;
  meals: PlannedMeal[];
  grocery: GroceryItem[];
  substitutions: Substitution[];
  budget: BudgetAssessment;
  /** "local" = deterministic engine, "ai" = generated via LLM. */
  source: "local" | "ai";
}
