import { SiteHeader } from "@/components/SiteHeader";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatCents,
  regenerateFromText,
  regenerateMeal,
} from "@/lib/meal/engine";
import type { GroceryCategory, MealPlan, MealType } from "@/lib/meal/types";
import { deletePlan, getPlan, updatePlan } from "@/lib/store";
import { cn } from "@/lib/utils";
import {
  Clock,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  TrendingDown,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Link, useLocation, useParams } from "wouter";

const MEAL_LABEL: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

const CATEGORY_LABEL: Record<GroceryCategory, string> = {
  produce: "Produce",
  meat: "Meat",
  seafood: "Seafood",
  dairy: "Dairy & eggs",
  bakery: "Bakery",
  pantry: "Pantry",
  frozen: "Frozen",
  spices: "Spices",
  other: "Other",
};

const QUICK_TWEAKS = ["Make it cheaper", "Make it vegetarian", "Something quicker", "Surprise me"];

export default function Plan() {
  const params = useParams();
  const [, navigate] = useLocation();
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [tweak, setTweak] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPlan(params.id ?? "").then((p) => {
      if (active) {
        setPlan(p);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [params.id]);

  const persist = async (next: MealPlan) => {
    setPlan(next);
    await updatePlan(next);
  };

  const toggleMeal = (mealId: string) => {
    if (!plan) return;
    const next = {
      ...plan,
      meals: plan.meals.map((m) => (m.id === mealId ? { ...m, completed: !m.completed } : m)),
    };
    persist(next);
  };

  const toggleGrocery = (itemId: string) => {
    if (!plan) return;
    const next = {
      ...plan,
      grocery: plan.grocery.map((g) => (g.id === itemId ? { ...g, purchased: !g.purchased } : g)),
    };
    persist(next);
  };

  const swapMeal = (mealId: string) => {
    if (!plan) return;
    const next = regenerateMeal(plan, mealId);
    persist({ ...next, id: plan.id, createdAt: plan.createdAt });
    toast.success("Meal swapped");
  };

  const handleRegenerate = async (text: string) => {
    if (!plan || !text.trim()) return;
    setBusy(true);
    try {
      const next =
        text.toLowerCase() === "surprise me"
          ? regenerateFromText(plan, "")
          : regenerateFromText(plan, text);
      const merged = { ...next, id: plan.id, createdAt: plan.createdAt };
      await persist(merged);
      setTweak("");
      toast.success("Plan updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t apply that — try different wording.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!plan) return;
    await deletePlan(plan.id);
    toast.success("Plan deleted");
    navigate("/");
  };

  const groceryGroups = useMemo(() => {
    if (!plan) return [];
    const map = new Map<GroceryCategory, typeof plan.grocery>();
    for (const item of plan.grocery) {
      const arr = map.get(item.category) ?? [];
      arr.push(item);
      map.set(item.category, arr);
    }
    return [...map.entries()];
  }, [plan]);

  if (loading) return <PlanSkeleton />;

  if (!plan) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <main className="container grid place-items-center py-24 text-center">
          <div className="space-y-4">
            <h1 className="font-display text-2xl font-bold">Plan not found</h1>
            <p className="text-muted-foreground">This plan may have been deleted or created on another device.</p>
            <Button asChild>
              <Link href="/new">Create a new plan</Link>
            </Button>
          </div>
        </main>
      </div>
    );
  }

  const { budget } = plan;
  const purchasedCount = plan.grocery.filter((g) => g.purchased).length;
  const statusColor =
    budget.status === "over"
      ? "text-destructive"
      : budget.status === "within"
        ? "text-success"
        : "text-warning";

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="container max-w-4xl py-8 md:py-12">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-3xl font-bold tracking-tight">Your day of meals</h1>
              <Badge variant={plan.source === "ai" ? "default" : "secondary"} className="gap-1">
                <Sparkles className="size-3" />
                {plan.source === "ai" ? "AI" : "Smart engine"}
              </Badge>
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Users className="size-4" />
                {plan.input.numberOfPeople} {plan.input.numberOfPeople === 1 ? "person" : "people"}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="size-4" />
                {plan.input.time}
              </span>
              {plan.input.diets?.map((d) => (
                <Badge key={d} variant="outline" className="capitalize">
                  {d.replace("-", " ")}
                </Badge>
              ))}
            </p>
          </div>
          <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={handleDelete}>
            <Trash2 className="size-4" /> Delete
          </Button>
        </div>

        {/* Budget feasibility */}
        <Card className="mb-6 border-border/70">
          <CardContent className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">Estimated day total</p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {formatCents(budget.totalCostCents)}
                  <span className="ml-2 text-base font-normal text-muted-foreground">
                    / {formatCents(plan.input.budgetMaxCents)} budget
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className={cn("text-sm font-semibold capitalize", statusColor)}>{budget.status} budget</p>
                <p className="text-xs text-muted-foreground">Feasibility {budget.feasibilityScore}/100</p>
              </div>
            </div>
            <Progress
              value={Math.min(100, Math.round((budget.totalCostCents / Math.max(1, plan.input.budgetMaxCents)) * 100))}
              className="mt-4"
            />
            <p className="mt-3 text-sm text-muted-foreground">{budget.message}</p>
            {budget.savingTips.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {budget.savingTips.map((tip) => (
                  <li key={tip} className="flex items-start gap-2 text-sm">
                    <TrendingDown className="mt-0.5 size-4 shrink-0 text-success" />
                    {tip}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Regeneration bar */}
        <Card className="mb-8 border-primary/30 bg-primary/5">
          <CardContent className="p-5">
            <label htmlFor="tweak" className="text-sm font-medium">
              Tweak this plan in plain English
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <Input
                id="tweak"
                value={tweak}
                onChange={(e) => setTweak(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleRegenerate(tweak)}
                placeholder="e.g. make it cheaper and vegetarian, no mushrooms"
                disabled={busy}
              />
              <Button onClick={() => handleRegenerate(tweak)} disabled={busy || !tweak.trim()} className="gap-1.5">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                Regenerate
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_TWEAKS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleRegenerate(q)}
                  disabled={busy}
                  className="rounded-full border border-border bg-background px-3 py-1 text-xs transition-colors hover:bg-accent disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {q}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="meals">
          <TabsList className="mb-4">
            <TabsTrigger value="meals">Meals</TabsTrigger>
            <TabsTrigger value="grocery">Grocery ({purchasedCount}/{plan.grocery.length})</TabsTrigger>
            <TabsTrigger value="swaps">Swaps ({plan.substitutions.length})</TabsTrigger>
          </TabsList>

          {/* Meals */}
          <TabsContent value="meals" className="space-y-4">
            {plan.meals.map((meal) => (
              <Card key={meal.id} className={cn("transition-opacity", meal.completed && "opacity-70")}>
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div className="flex items-start gap-3">
                    <Checkbox
                      checked={meal.completed}
                      onCheckedChange={() => toggleMeal(meal.id)}
                      aria-label={`Mark ${meal.name} as cooked`}
                      className="mt-1"
                    />
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-primary">
                        {MEAL_LABEL[meal.mealType]}
                      </p>
                      <CardTitle className={cn("text-lg", meal.completed && "line-through")}>
                        {meal.name}
                      </CardTitle>
                      <p className="mt-1 text-sm text-muted-foreground">{meal.description}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="size-3.5" /> {meal.timeMinutes} min
                        </span>
                        <span>·</span>
                        <span>{meal.cuisine}</span>
                        <span>·</span>
                        <span className="font-semibold text-foreground">{formatCents(meal.estimatedCost)}</span>
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0 gap-1.5 text-muted-foreground"
                    onClick={() => swapMeal(meal.id)}
                  >
                    <RefreshCw className="size-3.5" /> Swap
                  </Button>
                </CardHeader>
                <CardContent>
                  <Accordion type="single" collapsible>
                    <AccordionItem value="ingredients" className="border-b-0">
                      <AccordionTrigger className="py-2 text-sm">
                        Ingredients ({meal.ingredients.length})
                      </AccordionTrigger>
                      <AccordionContent>
                        <ul className="space-y-1.5">
                          {meal.ingredients.map((ing, i) => (
                            <li key={i} className="flex justify-between text-sm">
                              <span>
                                {ing.name}
                                <span className="text-muted-foreground">
                                  {" "}
                                  — {ing.quantity} {ing.unit}
                                </span>
                              </span>
                              <span className="tabular-nums text-muted-foreground">{formatCents(ing.cost)}</span>
                            </li>
                          ))}
                        </ul>
                      </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="steps" className="border-b-0">
                      <AccordionTrigger className="py-2 text-sm">Method</AccordionTrigger>
                      <AccordionContent>
                        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
                          {meal.steps.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ol>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </CardContent>
              </Card>
            ))}
          </TabsContent>

          {/* Grocery */}
          <TabsContent value="grocery" className="space-y-5">
            {groceryGroups.map(([category, items]) => (
              <div key={category}>
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  {CATEGORY_LABEL[category]}
                </h3>
                <Card>
                  <ul className="divide-y divide-border">
                    {items.map((item) => (
                      <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                        <Checkbox
                          checked={item.purchased}
                          onCheckedChange={() => toggleGrocery(item.id)}
                          aria-label={`Mark ${item.name} as bought`}
                        />
                        <span className={cn("flex-1 text-sm", item.purchased && "text-muted-foreground line-through")}>
                          {item.name}
                          <span className="text-muted-foreground">
                            {" "}
                            — {item.quantity} {item.unit}
                          </span>
                        </span>
                        <span className="text-sm tabular-nums text-muted-foreground">
                          {formatCents(item.estimatedCost)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
            ))}
          </TabsContent>

          {/* Swaps */}
          <TabsContent value="swaps" className="space-y-3">
            {plan.substitutions.length === 0 && (
              <p className="text-sm text-muted-foreground">No substitutions needed — this plan already fits well.</p>
            )}
            {plan.substitutions.map((s, i) => (
              <Card key={i}>
                <CardContent className="flex items-start justify-between gap-4 p-4">
                  <div>
                    <p className="text-sm">
                      <span className="font-medium">{s.original}</span>
                      <span className="text-muted-foreground"> → </span>
                      <span className="font-medium text-primary">{s.replacement}</span>
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">{s.reason}</p>
                    {s.dietTags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {s.dietTags.map((d) => (
                          <Badge key={d} variant="outline" className="text-xs capitalize">
                            {d.replace("-", " ")}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  {s.costDeltaCents > 0 ? (
                    <Badge className="shrink-0 gap-1 bg-success text-success-foreground hover:bg-success">
                      <TrendingDown className="size-3" /> Save {formatCents(s.costDeltaCents)}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="shrink-0">
                      +{formatCents(Math.abs(s.costDeltaCents))}
                    </Badge>
                  )}
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function PlanSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="container max-w-4xl space-y-6 py-12">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-24 w-full" />
        <div className="space-y-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </main>
    </div>
  );
}
