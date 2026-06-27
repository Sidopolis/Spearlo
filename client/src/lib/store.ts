// Plan persistence. Every operation writes to localStorage (so the app works
// offline and instantly) and best-effort syncs to the Neon-backed /api when a
// database is configured. Reads prefer the API and fall back to localStorage.

import { getDeviceId } from "./device";
import type { MealPlan } from "./meal/types";

const LS_KEY = "spearlo:plans";

function readLocal(): MealPlan[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as MealPlan[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(plans: MealPlan[]): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(plans));
  } catch {
    /* storage full or unavailable — API may still hold the data */
  }
}

function upsertLocal(plan: MealPlan): void {
  const plans = readLocal();
  const idx = plans.findIndex((p) => p.id === plan.id);
  if (idx >= 0) plans[idx] = plan;
  else plans.unshift(plan);
  writeLocal(plans);
}

/** Fetch /api with the device header; returns null on any failure so callers fall back. */
async function api<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(`/api${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        "x-device-id": getDeviceId(),
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function listPlans(): Promise<MealPlan[]> {
  const remote = await api<MealPlan[]>("/plans");
  if (remote) {
    writeLocal(remote);
    return remote;
  }
  return readLocal().sort((a, b) => b.createdAt - a.createdAt);
}

export async function getPlan(id: string): Promise<MealPlan | null> {
  const remote = await api<MealPlan>(`/plans/${id}`);
  if (remote) return remote;
  return readLocal().find((p) => p.id === id) ?? null;
}

export async function savePlan(plan: MealPlan): Promise<void> {
  upsertLocal(plan);
  await api("/plans", { method: "POST", body: JSON.stringify({ plan }) });
}

export async function updatePlan(plan: MealPlan): Promise<void> {
  upsertLocal(plan);
  await api(`/plans/${plan.id}`, { method: "PATCH", body: JSON.stringify({ plan }) });
}

export async function deletePlan(id: string): Promise<void> {
  writeLocal(readLocal().filter((p) => p.id !== id));
  await api(`/plans/${id}`, { method: "DELETE" });
}
