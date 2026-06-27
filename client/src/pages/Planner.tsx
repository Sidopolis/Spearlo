import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { generateMealPlan } from "@/lib/ai";
import { cn } from "@/lib/utils";
import type { Diet, PlanInput, TimeBudget } from "@/lib/meal/types";
import { savePlan } from "@/lib/store";
import { Loader2, Minus, Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

const DIETS: { value: Diet; label: string }[] = [
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "gluten-free", label: "Gluten-free" },
  { value: "dairy-free", label: "Dairy-free" },
  { value: "nut-free", label: "Nut-free" },
  { value: "pescatarian", label: "Pescatarian" },
  { value: "halal", label: "Halal" },
];

const TIMES: { value: TimeBudget; label: string; hint: string }[] = [
  { value: "quick", label: "Quick", hint: "15–20 min" },
  { value: "moderate", label: "Moderate", hint: "20–40 min" },
  { value: "plenty", label: "Plenty", hint: "40+ min" },
];

const CUISINES = ["Italian", "Indian", "Mexican", "Chinese", "Japanese", "Mediterranean", "American"];

export default function Planner() {
  const [, navigate] = useLocation();
  const [people, setPeople] = useState(2);
  const [budgetMin, setBudgetMin] = useState("8");
  const [budgetMax, setBudgetMax] = useState("20");
  const [time, setTime] = useState<TimeBudget>("moderate");
  const [diets, setDiets] = useState<Set<Diet>>(new Set());
  const [cuisine, setCuisine] = useState("any");
  const [avoid, setAvoid] = useState("");
  const [loading, setLoading] = useState(false);

  const toggleDiet = (d: Diet) => {
    setDiets((prev) => {
      const next = new Set(prev);
      next.has(d) ? next.delete(d) : next.add(d);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const min = Math.round(parseFloat(budgetMin) * 100);
    const max = Math.round(parseFloat(budgetMax) * 100);

    if (Number.isNaN(min) || Number.isNaN(max) || min < 0 || max <= 0) {
      toast.error("Enter a valid daily budget.");
      return;
    }
    if (max < min) {
      toast.error("Max budget must be at least the minimum.");
      return;
    }

    const input: PlanInput = {
      numberOfPeople: people,
      budgetMinCents: min,
      budgetMaxCents: max,
      time,
      diets: [...diets],
      cuisine: cuisine === "any" ? undefined : cuisine,
      avoid: avoid
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    };

    setLoading(true);
    try {
      const plan = await generateMealPlan(input);
      await savePlan(plan);
      navigate(`/plan/${plan.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate a plan. Try loosening your filters.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader showNew={false} />
      <main className="container max-w-2xl py-10 md:py-14">
        <div className="mb-8">
          <h1 className="font-display text-3xl font-bold tracking-tight">Plan your day</h1>
          <p className="mt-2 text-muted-foreground">
            A few details and Spearlo builds breakfast, lunch and dinner around them.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* People */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">How many people?</CardTitle>
              <CardDescription>Meals and grocery quantities scale to your household.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setPeople((p) => Math.max(1, p - 1))}
                  aria-label="Fewer people"
                  disabled={people <= 1}
                >
                  <Minus className="size-4" />
                </Button>
                <span className="w-12 text-center font-display text-2xl font-bold tabular-nums" aria-live="polite">
                  {people}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setPeople((p) => Math.min(12, p + 1))}
                  aria-label="More people"
                  disabled={people >= 12}
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Budget */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Daily budget</CardTitle>
              <CardDescription>Total for all meals, per day (USD).</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="budgetMin">Minimum</Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                    <Input
                      id="budgetMin"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.5"
                      value={budgetMin}
                      onChange={(e) => setBudgetMin(e.target.value)}
                      className="pl-7"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="budgetMax">Maximum</Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                    <Input
                      id="budgetMax"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.5"
                      value={budgetMax}
                      onChange={(e) => setBudgetMax(e.target.value)}
                      className="pl-7"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Time */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Time to cook</CardTitle>
              <CardDescription>How long per meal, roughly?</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Time to cook">
                {TIMES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    role="radio"
                    aria-checked={time === t.value}
                    onClick={() => setTime(t.value)}
                    className={cn(
                      "rounded-lg border p-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      time === t.value
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border hover:bg-accent"
                    )}
                  >
                    <span className="block font-medium">{t.label}</span>
                    <span className="block text-xs text-muted-foreground">{t.hint}</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Diets */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dietary needs</CardTitle>
              <CardDescription>Optional — pick any that apply.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {DIETS.map((d) => {
                  const active = diets.has(d.value);
                  return (
                    <button
                      key={d.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDiet(d.value)}
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border hover:bg-accent"
                      )}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Cuisine + avoid */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Preferences</CardTitle>
              <CardDescription>Optional cuisine lean and ingredients to skip.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="cuisine">Cuisine</Label>
                <Select value={cuisine} onValueChange={setCuisine}>
                  <SelectTrigger id="cuisine">
                    <SelectValue placeholder="Any cuisine" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any cuisine</SelectItem>
                    {CUISINES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="avoid">Avoid (comma separated)</Label>
                <Input
                  id="avoid"
                  placeholder="e.g. mushrooms, shrimp"
                  value={avoid}
                  onChange={(e) => setAvoid(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Button type="submit" size="lg" className="w-full gap-2" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Building your plan…
              </>
            ) : (
              <>
                <Sparkles className="size-4" /> Generate my plan
              </>
            )}
          </Button>
        </form>
      </main>
    </div>
  );
}
