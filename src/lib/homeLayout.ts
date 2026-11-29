import { useSyncExternalStore } from 'react';

export const HOME_CARD_KEYS = ['stats', 'accounts', 'insight', 'upcoming', 'budgets', 'goals', 'recent'] as const;
export type HomeCardKey = (typeof HOME_CARD_KEYS)[number];
export type HomeCard = { key: HomeCardKey; hidden: boolean };

const STORAGE_KEY = 'tohobil.home.layout';
const listeners = new Set<() => void>();
let cached: HomeCard[] | null = null;

/** Keeps saved order, drops unknown keys and appends cards added in later versions. */
export function normalizeHomeLayout(saved: unknown): HomeCard[] {
  const list = Array.isArray(saved) ? saved : [];
  const seen = new Set<HomeCardKey>();
  const result: HomeCard[] = [];
  for (const item of list) {
    const key = (item as HomeCard)?.key;
    if (!HOME_CARD_KEYS.includes(key) || seen.has(key)) continue;
    seen.add(key);
    result.push({ key, hidden: Boolean((item as HomeCard).hidden) });
  }
  for (const key of HOME_CARD_KEYS) if (!seen.has(key)) result.push({ key, hidden: false });
  return result;
}

export function getHomeLayout(): HomeCard[] {
  if (cached) return cached;
  try {
    cached = normalizeHomeLayout(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'));
  } catch {
    cached = normalizeHomeLayout([]);
  }
  return cached;
}

export function saveHomeLayout(layout: HomeCard[]): void {
  cached = normalizeHomeLayout(layout);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
  } catch {
    // The layout still applies for this session.
  }
  listeners.forEach((listener) => listener());
}

export function moveHomeCard(layout: HomeCard[], index: number, delta: -1 | 1): HomeCard[] {
  const target = index + delta;
  if (target < 0 || target >= layout.length) return layout;
  const next = [...layout];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function useHomeLayout(): HomeCard[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getHomeLayout,
  );
}
