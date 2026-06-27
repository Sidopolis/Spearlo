import { Logo, LogoMark } from "@/components/Logo";
import { SiteHeader } from "@/components/SiteHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatCents } from "@/lib/meal/engine";
import type { MealPlan } from "@/lib/meal/types";
import { listPlans } from "@/lib/store";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  ListChecks,
  Replace,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";

const STEPS = [
  { n: "01", title: "Tell us your day", body: "People, budget, time and any dietary needs — a 30-second form." },
  { n: "02", title: "Get a full plan", body: "Breakfast, lunch and dinner with a costed, categorised grocery list." },
  { n: "03", title: "Tweak in plain English", body: "“Make it cheaper”, “vegetarian”, “no mushrooms” — regenerate instantly." },
];

const FEATURES = [
  { icon: Sparkles, title: "Smart daily plan", body: "Three meals matched to your household, time budget and diet — every plan is feasible, never random." },
  { icon: ListChecks, title: "Costed grocery list", body: "Ingredients auto-aggregated and grouped by aisle, with per-item estimates you can check off as you shop." },
  { icon: Wallet, title: "Budget feasibility", body: "A live feasibility score tells you if the day fits your budget, with concrete money-saving swaps when it doesn’t." },
  { icon: Replace, title: "Substitutions", body: "Cheaper, vegan, dairy-free or gluten-free swaps for the ingredients you actually have on the list." },
];

export default function Home() {
  const [recent, setRecent] = useState<MealPlan[]>([]);

  useEffect(() => {
    listPlans().then((plans) => setRecent(plans.slice(0, 3)));
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader showNew={false} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 left-1/2 size-[42rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl"
        />
        <div className="container relative grid items-center gap-12 py-16 md:py-24 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-7"
          >
            <Badge variant="secondary" className="gap-1.5 rounded-full px-3 py-1">
              <Sparkles className="size-3.5 text-primary" />
              Your daily cooking co-pilot
            </Badge>
            <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              A cooking to-do list,
              <span className="block text-primary">planned around your day.</span>
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">
              Spearlo turns your budget, time and diet into a complete day of meals —
              breakfast, lunch and dinner — with a costed grocery list, smart
              substitutions and budget feasibility built in.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="gap-2">
                <Link href="/new">
                  Plan my day <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#how">See how it works</a>
              </Button>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-muted-foreground">
              {["No login required", "Works offline", "Free to use"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-success" />
                  {t}
                </li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="relative"
          >
            <Card className="overflow-hidden border-border/70 p-0 shadow-xl">
              <div className="flex items-center justify-between border-b border-border/60 bg-muted/40 px-5 py-3">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <LogoMark className="size-4 text-primary" /> Today’s plan
                </span>
                <Badge className="bg-success text-success-foreground hover:bg-success">Within budget</Badge>
              </div>
              <div className="space-y-3 p-5">
                {[
                  { meal: "Breakfast", name: "Avocado Eggs on Toast", cost: 296 },
                  { meal: "Lunch", name: "Lemon Chickpea Salad", cost: 268 },
                  { meal: "Dinner", name: "Chickpea Coconut Curry", cost: 306 },
                ].map((m) => (
                  <div
                    key={m.meal}
                    className="flex items-center gap-3 rounded-lg border border-border/60 bg-card p-3"
                  >
                    <span className="grid size-9 place-items-center rounded-md bg-primary/10 text-primary">
                      <CheckCircle2 className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">{m.meal}</p>
                      <p className="truncate font-medium">{m.name}</p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{formatCents(m.cost)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
                  <span className="text-muted-foreground">Estimated day total</span>
                  <span className="font-semibold tabular-nums">{formatCents(870)}</span>
                </div>
              </div>
            </Card>
          </motion.div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-border/60 bg-muted/30 py-16 md:py-24">
        <div className="container">
          <div className="mb-12 max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              From a busy day to dinner, in three steps
            </h2>
            <p className="mt-3 text-muted-foreground">
              No endless recipe scrolling. Spearlo makes the decisions, you do the cooking.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <Card key={s.n} className="p-6">
                <span className="font-display text-2xl font-bold text-primary/70">{s.n}</span>
                <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.body}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-16 md:py-24">
        <div className="container">
          <div className="grid gap-6 sm:grid-cols-2">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <Card key={f.title} className="flex gap-4 p-6 transition-shadow hover:shadow-md">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold">{f.title}</h3>
                    <p className="mt-1.5 text-sm text-muted-foreground">{f.body}</p>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Recent plans */}
      {recent.length > 0 && (
        <section className="border-t border-border/60 py-16">
          <div className="container">
            <h2 className="mb-6 font-display text-2xl font-bold tracking-tight">Your recent plans</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recent.map((p) => (
                <Link key={p.id} href={`/plan/${p.id}`}>
                  <Card className="cursor-pointer p-5 transition-shadow hover:shadow-md">
                    <p className="text-xs text-muted-foreground">
                      {new Date(p.createdAt).toLocaleDateString(undefined, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                    <p className="mt-1 font-semibold">
                      {p.meals.map((m) => m.name.split(" ")[0]).join(" · ")}
                    </p>
                    <div className="mt-3 flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        {p.input.numberOfPeople} {p.input.numberOfPeople === 1 ? "person" : "people"}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatCents(p.budget.totalCostCents)}
                      </span>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="border-t border-border/60 bg-gradient-to-b from-primary/5 to-primary/10 py-20">
        <div className="container text-center">
          <h2 className="mx-auto max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Stop wondering what’s for dinner.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Build your first plan in under a minute — no account, no setup.
          </p>
          <Button asChild size="lg" className="mt-7 gap-2">
            <Link href="/new">
              Plan my day <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="border-t border-border/60 py-8">
        <div className="container flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row">
          <Logo />
          <p>Built as a smart cooking assistant. © {new Date().getFullYear()} Spearlo.</p>
        </div>
      </footer>
    </div>
  );
}
