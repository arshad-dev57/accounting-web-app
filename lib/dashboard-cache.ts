/**
 * Module-level dashboard cache (survives keep-alive unmount / module switch).
 * Stale-while-revalidate: show cached data instantly, refresh in background when stale.
 */

export const DASHBOARD_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

type CacheEntry = {
  data: unknown;
  fetchedAt: number;
};

const memoryStore = new Map<string, CacheEntry>();

let companyListenerBound = false;

function bindCompanyListener() {
  if (companyListenerBound || typeof window === 'undefined') return;
  companyListenerBound = true;
  window.addEventListener('active-company-changed', () => {
    memoryStore.clear();
  });
}

export function buildDashboardCacheKey(parts: {
  module: 'sales' | 'accounting' | 'purchases' | string;
  period: string;
  fiscalYearId?: string | null;
  companyId?: string | null;
}): string {
  return [
    parts.module,
    String(parts.period || 'default'),
    String(parts.fiscalYearId || 'none'),
    String(parts.companyId || 'default'),
  ].join('|');
}

export function readDashboardCache<T>(
  key: string,
  ttlMs = DASHBOARD_CACHE_TTL_MS
): { data: T; fetchedAt: number; fresh: boolean; age: number } | null {
  bindCompanyListener();
  const entry = memoryStore.get(key);
  if (!entry) return null;
  const age = Date.now() - entry.fetchedAt;
  return {
    data: entry.data as T,
    fetchedAt: entry.fetchedAt,
    fresh: age < ttlMs,
    age,
  };
}

export function writeDashboardCache(key: string, data: unknown): void {
  bindCompanyListener();
  memoryStore.set(key, { data, fetchedAt: Date.now() });
}

export function clearDashboardCache(modulePrefix?: string): void {
  if (!modulePrefix) {
    memoryStore.clear();
    return;
  }
  for (const key of Array.from(memoryStore.keys())) {
    if (key.startsWith(`${modulePrefix}|`)) memoryStore.delete(key);
  }
}
