# 🍳 Spearlo

**An AI cooking to-do list that plans your whole day of meals.**

Spearlo turns four simple inputs — _how many people, your budget, how much time, and any dietary needs_ — into a complete, practical day of cooking: **breakfast, lunch and dinner**, a **costed grocery list**, smart **ingredient substitutions**, and a **budget-feasibility check** that tells you whether the day actually fits your wallet (and how to fix it if it doesn't).

It runs **with zero setup** — no login, no database, no API key required — yet upgrades cleanly to a real **Neon Postgres** database and **AI generation** when you add them.

---

## 1. Chosen vertical

**Cooking → a personal daily meal-planning assistant.**

The persona is a busy home cook deciding _"what do I actually make today, with the money and time I have?"_. Spearlo replaces endless recipe-scrolling with one decisive plan and a ready-to-shop list.

The structured meal-planning flow produces exactly what the brief asks for:

- ✅ A **breakfast / lunch / dinner** plan
- ✅ A **grocery list** (auto-aggregated, categorised by aisle, costed)
- ✅ **Substitutions** (cheaper / vegan / dairy-free / gluten-free / nut-free swaps)
- ✅ **Budget-feasibility logic** (status + score + concrete money-saving tips)

---

## 2. Approach & logic

The heart of Spearlo is a **deterministic meal-planning engine** (`client/src/lib/meal/`) — pure, testable TypeScript with no I/O. This is a deliberate design choice: the assistant must always work, instantly, even offline, and its decisions must be explainable.

**How a plan is built:**

1. **Filter** — From a curated cookbook of recipes, keep only those matching the user's **hard constraints** (diet + avoided ingredients) and **soft constraints** (cuisine preference, with graceful fallback).
2. **Select** — A seeded PRNG picks one recipe per meal type, so a given input reproducibly yields the same plan (great for testing and "Surprise me").
3. **Scale** — Ingredient quantities and per-serving costs are multiplied by household size (all money is handled in integer **cents** to avoid floating-point drift).
4. **Budget-fit (the decision-making step)** — A greedy optimiser repeatedly swaps the most expensive meal for a cheaper valid alternative until the day fits the user's max budget, or no cheaper option exists. This is the "logical decision making based on user context" in action.
5. **Aggregate** — Ingredients across all three meals are merged into a single grocery list, grouped by category and summed.
6. **Assess** — Total cost is compared to the budget range → `under` / `within` / `over`, a 0–100 feasibility score, a plain-English message, and ranked money-saving tips.
7. **Suggest substitutions** — Rule-based swaps are surfaced, prioritised by savings when over budget, or by relevance to the user's diet otherwise.

**Natural-language regeneration** — Users refine plans by typing things like _"make it cheaper and vegetarian, no mushrooms"_. `parseConstraints()` extracts diets, cuisine, ingredients to avoid, and intent flags (cheaper / quicker), then re-runs the engine while preserving the plan's identity.

**Optional AI layer** — When an `OPENAI_API_KEY` is configured, `/api/generate` asks an LLM to pick creative recipes that respect the constraints, then feeds them back through the _same_ engine for grocery/budget/substitution assembly — so the output shape is identical and the budget logic is never bypassed. If the AI is unavailable for any reason, the client silently falls back to the local engine.

---

## 3. How the solution works (architecture)

```
client/                 React + Vite + Tailwind v4 SPA
  src/lib/meal/         ← the engine (data, types, generation, budget, subs) + tests
  src/lib/store.ts      ← persistence: /api first, localStorage fallback
  src/lib/ai.ts         ← optional AI call with local fallback
  src/pages/            ← Home, Planner (form), Plan (results)
api/                    Vercel serverless functions
  plans/                ← CRUD, scoped to an anonymous device id
  generate.ts           ← optional LLM generation (reuses the engine)
db/schema.ts            Drizzle (Postgres / Neon) schema
```

**Persistence is resilient by design.** Every save writes to `localStorage` immediately _and_ best-effort syncs to the database. Reads prefer the API and fall back to local. So:

- No `DATABASE_URL`? → works entirely in the browser.
- `DATABASE_URL` set? → plans persist in Neon Postgres, scoped per device (no login needed).

---

## 4. Run it locally

> Requires Node 18+.

```bash
npm install
npm run dev          # http://localhost:5173  (frontend only; uses localStorage)
```

To run the serverless API + database locally too, use the Vercel CLI:

```bash
npm i -g vercel
vercel dev
```

Other scripts:

```bash
npm run check        # TypeScript type-check
npm test             # run the engine unit tests (Vitest)
npm run build        # production build → dist/
```

---

## 5. Add a real database (free Neon Postgres) — step by step

Spearlo works without this, but here's how to give it a proper database:

1. Go to **https://neon.tech** and sign up (free tier is plenty).
2. Click **Create project** → pick any name/region → **Create**.
3. On the project dashboard, open **Connection Details** and copy the **connection string** (it looks like `postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require`).
4. Create a `.env` file in the project root (copy `.env.example`) and paste it:
   ```
   DATABASE_URL=postgresql://...your...string...
   ```
5. Create the table:
   ```bash
   npm run db:push
   ```
6. Run `vercel dev` (or deploy) — plans now persist in Neon.

> Prefer the Vercel route? In your Vercel project, go to **Storage → Create → Neon**, and Vercel injects `DATABASE_URL` automatically. Then run `npm run db:push` once.

---

## 6. Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel, **Add New → Project** and import the repo (framework auto-detects as **Vite**; settings are in `vercel.json`).
3. _(Optional)_ Add environment variables: `DATABASE_URL` (Neon) and/or `OPENAI_API_KEY`.
4. **Deploy.** The SPA is served from `dist/` and the functions in `api/` run automatically.

---

## 7. Assumptions made

- **Single-day** planning (one breakfast/lunch/dinner). History stores past days.
- Costs are **rough US grocery estimates in cents** for demonstration; they're consistent enough to drive realistic budget logic, not live store prices.
- **No accounts** — plans are scoped to an anonymous, per-browser device id. This keeps the app frictionless and avoids storing personal data (a privacy/security win).
- Ingredient quantities scale **linearly** with household size.
- The local cookbook is curated for variety and dietary coverage rather than exhaustiveness; the optional AI layer adds open-ended creativity.

---

## 8. Evaluation notes

- **Code quality** — typed throughout, the engine is pure and isolated from UI/IO.
- **Security** — no secrets in the client; DB rows are device-scoped and ownership-checked on every API call; no PII collected.
- **Efficiency** — integer-cent math, memoised grouping, single-pass aggregation.
- **Testing** — `client/src/lib/meal/engine.test.ts` covers generation, scaling, diet filtering, grocery aggregation, budget logic, substitutions and NL parsing (`npm test`).
- **Accessibility** — semantic landmarks, labelled controls, `aria-*` on custom toggles, visible focus rings, keyboard-operable forms, and a light/dark theme.

---

Built as a focused, real-world AI micro-app. © Spearlo.
