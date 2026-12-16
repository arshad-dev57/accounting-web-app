/** Login-session RBAC cache. Fetch once at login; sidebar reads this until logout. */

export const EFFECTIVE_CACHE_KEY = 'user_effective_rbac';

export type EffectivePermissionInfo = {
  granted: boolean;
  scope?: string | null;
  source?: string;
  module?: string;
  resource?: string;
  action?: string;
};

export type EffectiveCachePayload = {
  userId: string;
  permissionMap: Record<string, EffectivePermissionInfo>;
  scopes: Record<string, string>;
  timestamp: number;
};

let permissionsInflight: Promise<EffectiveCachePayload | null> | null = null;

export function getPermissionsInflight() {
  return permissionsInflight;
}

export function setPermissionsInflight(
  value: Promise<EffectiveCachePayload | null> | null
) {
  permissionsInflight = value;
}

/** True when this user already has a login-cached RBAC map (empty map is valid). */
export function hasSessionPermissionCache(userId: string): boolean {
  const cached = readEffectiveCache(userId);
  return !!cached && cached.permissionMap != null && typeof cached.permissionMap === 'object';
}

export function readEffectiveCache(userId: string): EffectiveCachePayload | null {
  if (typeof window === 'undefined') return null;
  const cachedRaw = localStorage.getItem(EFFECTIVE_CACHE_KEY);
  if (!cachedRaw) return null;
  try {
    const cached = JSON.parse(cachedRaw) as EffectiveCachePayload;
    if (cached.userId !== userId || !cached.permissionMap) {
      localStorage.removeItem(EFFECTIVE_CACHE_KEY);
      return null;
    }
    return cached;
  } catch {
    localStorage.removeItem(EFFECTIVE_CACHE_KEY);
    return null;
  }
}

export function writeEffectiveCache(payload: EffectiveCachePayload) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(EFFECTIVE_CACHE_KEY, JSON.stringify(payload));
}

/** Drop in-memory + localStorage RBAC cache (call on logout). */
export function clearEffectivePermissionsCache() {
  permissionsInflight = null;
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(EFFECTIVE_CACHE_KEY);
  } catch {
    /* ignore */
  }
}
