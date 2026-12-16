'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  isAdminRole,
  loadUserFromLocal,
  type StoredUser,
  type UserPermission,
} from './permission-service';
import { canViewRegisteredUsers } from './platform-owners';
import { apiClient } from './api-client';
import {
  moduleKeyCandidates,
  resolveSubPageResources,
} from './permission-nav-aliases';
import {
  clearEffectivePermissionsCache,
  getPermissionsInflight,
  readEffectiveCache,
  setPermissionsInflight,
  writeEffectiveCache,
  type EffectiveCachePayload,
  type EffectivePermissionInfo,
} from './effective-rbac-cache';

// Effective RBAC permission hook
export type { UserPermission };
export type UserData = StoredUser;
export type { EffectivePermissionInfo };
export { clearEffectivePermissionsCache };

/**
 * Network fetch of effective permissions — only for login / explicit refresh.
 * Result is written to localStorage (`user_effective_rbac`) for the whole session.
 */
async function fetchAndCacheEffectivePermissions(
  userId: string
): Promise<EffectiveCachePayload | null> {
  const inflight = getPermissionsInflight();
  if (inflight) return inflight;

  clearEffectivePermissionsCache();

  const request = (async () => {
    try {
      const res = await apiClient.get<any>(
        `/api/admin/roles/user-effective-permissions/${userId}`
      );
      if (!res.success) return null;
      const payload = res.data?.data ?? res.data;
      const effective = payload?.effective;
      if (!effective) return null;
      const next: EffectiveCachePayload = {
        userId,
        permissionMap: effective.permissionMap || {},
        scopes: effective.scopes || {},
        timestamp: Date.now(),
      };
      writeEffectiveCache(next);
      return next;
    } catch {
      return null;
    } finally {
      setPermissionsInflight(null);
    }
  })();

  setPermissionsInflight(request);
  return request;
}

/** Call once at login (or tenant hydrate). Sidebar then uses cache only. */
export async function prefetchEffectivePermissions(userId: string): Promise<void> {
  if (!userId) return;
  await fetchAndCacheEffectivePermissions(userId);
}

export function usePermissions() {
  const [user, setUser] = useState<UserData | null>(null);
  /** True until login cache is applied (admin: instant). */
  const [loading, setLoading] = useState(true);
  const [effectiveMap, setEffectiveMap] = useState<Record<string, EffectivePermissionInfo>>({});
  const [scopesMap, setScopesMap] = useState<Record<string, string>>({});
  /** True once we have a trusted map (or confirmed admin) — prevents dashboard flash. */
  const [ready, setReady] = useState(false);

  /**
   * Apply login-cached RBAC. Does NOT call the API on normal page mounts.
   * `forceRefresh=true` only for explicit reload (e.g. after role change).
   */
  const loadUserData = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true);
      if (forceRefresh) setReady(false);
      if (typeof window !== 'undefined' && !localStorage.getItem('auth_token')) {
        try {
          const { hydrateAuthFromSession } = await import('./auth-session-hydrate');
          await hydrateAuthFromSession();
        } catch {
          /* ignore */
        }
      }
      const parsedUser = loadUserFromLocal();
      setUser(parsedUser);

      if (!parsedUser?.id) {
        setEffectiveMap({});
        setScopesMap({});
        return;
      }

      // Admins: full access — no RBAC map needed
      if (isAdminRole(parsedUser.role)) {
        setEffectiveMap({});
        setScopesMap({});
        clearEffectivePermissionsCache();
        setReady(true);
        return;
      }

      // Explicit refresh (rare): hit API once and replace cache
      if (forceRefresh) {
        const next = await fetchAndCacheEffectivePermissions(parsedUser.id);
        if (next) {
          setEffectiveMap(next.permissionMap || {});
          setScopesMap(next.scopes || {});
        }
        setReady(true);
        return;
      }

      // Normal path: login cache only — no API
      const warm = readEffectiveCache(parsedUser.id);
      if (warm) {
        setEffectiveMap(warm.permissionMap || {});
        setScopesMap(warm.scopes || {});
        setReady(true);
        return;
      }

      // Cache missing (e.g. cleared) but still logged in — recover once, then stay on cache
      const recovered = await fetchAndCacheEffectivePermissions(parsedUser.id);
      if (recovered) {
        setEffectiveMap(recovered.permissionMap || {});
        setScopesMap(recovered.scopes || {});
      } else {
        setEffectiveMap({});
        setScopesMap({});
      }
      setReady(true);
    } catch (error) {
      console.error('❌ [usePermissions] Error loading user data:', error);
      setReady(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUserData(false);
  }, [loadUserData]);

  // After tenant hydrate: re-read cache written by prefetch (no second API)
  useEffect(() => {
    const onHydrated = () => {
      void loadUserData(false);
    };
    window.addEventListener('auth-session-hydrated', onHydrated);
    return () => window.removeEventListener('auth-session-hydrated', onHydrated);
  }, [loadUserData]);

  const admin = isAdminRole(user?.role);

  /**
   * Universal permission checker
   * Usage:
   *   can('sales.orders', 'create')
   *   can('sales.orders.create')
   *   can('accounting-journal-entries') // legacy fallback
   */
  const can = (resourceOrPerm: string, action?: string, requiredScope?: string): boolean => {
    if (!user) return false;
    if (admin) return true;

    // Normalise permission string
    let fullKey = resourceOrPerm;
    if (action) {
      fullKey = `${resourceOrPerm}.${action}`;
    }

    // 1. Check modern effective permission map (inventory ↔ warehouse alias)
    const keyCandidates =
      fullKey.startsWith('warehouse.')
        ? [fullKey, fullKey.replace(/^warehouse\./, 'inventory.')]
        : fullKey.startsWith('inventory.')
          ? [fullKey, fullKey.replace(/^inventory\./, 'warehouse.')]
          : [fullKey];

    for (const key of keyCandidates) {
      const modernPerm = effectiveMap[key];
      if (modernPerm !== undefined) {
        if (modernPerm.granted) {
          if (
            requiredScope &&
            modernPerm.scope &&
            modernPerm.scope !== 'ALL' &&
            modernPerm.scope !== requiredScope
          ) {
            return false;
          }
          return true;
        }
        return false;
      }
    }

    // 2. Legacy UserPermission fallback
    // e.g. "sales.orders.create" -> page candidates: ["sales-orders", "orders"]
    const parts = fullKey.split('.');
    if (parts.length >= 2) {
      const mod = parts[0];
      const res = parts[1].replace(/_/g, '-');
      const act = parts[2] || action || 'view';
      const mods =
        mod === 'warehouse' || mod === 'inventory' ? ['inventory', 'warehouse'] : [mod];

      const candidatePages = mods.flatMap((m) => [
        `${m}-${res}`,
        `${m}-${m}-${res}`,
      ]);
      candidatePages.push(res);

      const perm = user.permissions?.find((p) =>
        candidatePages.includes(p.page.toLowerCase())
      );

      if (perm) {
        if (act === 'view') return perm.canView;
        if (act === 'create') return perm.canCreate || perm.canView;
        if (act === 'edit') return perm.canEdit || perm.canView;
        if (act === 'delete') return perm.canDelete || perm.canView;
        return perm.canView;
      }
    }

    // 3. Fallback direct page check
    const directPerm = user.permissions?.find(
      (p) => p.page.toLowerCase() === resourceOrPerm.toLowerCase()
    );
    if (directPerm) {
      return directPerm.canView;
    }

    return false;
  };

  /**
   * Widget-level dashboard permission checker
   */
  const canWidget = (widgetKey: string): boolean => {
    if (!user) return false;
    if (admin) return true;

    // Normalise widget key e.g. "widgets_sales" or "sales_summary"
    const key = widgetKey.startsWith('widgets_') ? widgetKey : `widgets_${widgetKey}`;
    const permKey = `dashboard.${key}.view`;

    if (effectiveMap[permKey] !== undefined) {
      return effectiveMap[permKey].granted;
    }

    // Fallback: if user can access the parent module, show widget
    if (widgetKey.includes('sales') && hasModuleAccess('sales')) return true;
    if (widgetKey.includes('purchase') && hasModuleAccess('purchases')) return true;
    if (widgetKey.includes('inventory') && hasModuleAccess('warehouse')) return true;
    if ((widgetKey.includes('financial') || widgetKey.includes('cash') || widgetKey.includes('bank')) && hasModuleAccess('accounting')) return true;

    return false;
  };

  /** Legacy helper for backward compatibility */
  const hasPermission = (page: string): boolean => {
    if (!user) return false;
    if (admin) return true;
    const permission = user.permissions?.find(
      (p) => p.page.toLowerCase() === page.toLowerCase()
    );
    return permission?.canView || false;
  };

  /** Legacy helper for backward compatibility */
  const hasModuleAccess = useCallback(
    (module: string): boolean => {
      if (!user) return false;
      if (admin) return true;

      const moduleLower = module.toLowerCase();

      const hasModern = Object.keys(effectiveMap).some(
        (k) => k.startsWith(`${moduleLower}.`) && effectiveMap[k].granted
      );
      if (hasModern) return true;

      if (moduleLower === 'warehouse' || moduleLower === 'inventory') {
        const alt = moduleLower === 'warehouse' ? 'inventory' : 'warehouse';
        const hasAlt = Object.keys(effectiveMap).some(
          (k) => k.startsWith(`${alt}.`) && effectiveMap[k].granted
        );
        if (hasAlt) return true;
      }

      return (
        user.permissions?.some((p) => {
          const pageLower = p.page.toLowerCase();
          return (pageLower.startsWith(moduleLower) || pageLower === moduleLower) && p.canView;
        }) || false
      );
    },
    [user, admin, effectiveMap]
  );

  /**
   * Main /dashboard module-tile visibility.
   * 1) Explicit dashboard.module_<key>.view
   * 2) Fallback: any permission in that business module (e.g. accounting.*)
   */
  const canAccessDashboardModule = useCallback(
    (moduleKey: string): boolean => {
      if (!user) return false;
      if (admin) return true;

      const key = moduleKey.toLowerCase();
      const tileKey = `dashboard.module_${key}.view`;

      if (effectiveMap[tileKey]?.granted) return true;

      if (key === 'tax') {
        return (
          hasModuleAccess('accounting') ||
          hasModuleAccess('tax') ||
          Object.keys(effectiveMap).some(
            (k) => k.startsWith('reports.tax.') && effectiveMap[k].granted
          )
        );
      }

      if (key === 'users') {
        return (
          hasModuleAccess('settings') ||
          effectiveMap['settings.users.view']?.granted === true ||
          effectiveMap['settings.roles.view']?.granted === true
        );
      }

      if (key === 'settings') {
        return (
          hasModuleAccess('settings') ||
          effectiveMap['settings.users.view']?.granted === true ||
          effectiveMap['settings.roles.view']?.granted === true ||
          Object.keys(effectiveMap).some(
            (k) => k.startsWith('settings.') && effectiveMap[k].granted
          )
        );
      }

      if (key === 'import') {
        return (
          hasModuleAccess('import') ||
          hasModuleAccess('purchases') ||
          hasModuleAccess('warehouse') ||
          hasModuleAccess('inventory')
        );
      }

      if (key === 'export') {
        return (
          hasModuleAccess('export') ||
          hasModuleAccess('sales') ||
          hasModuleAccess('warehouse') ||
          hasModuleAccess('inventory')
        );
      }

      if (key === 'trading') {
        return (
          hasModuleAccess('trading') ||
          hasModuleAccess('sales') ||
          hasModuleAccess('purchases') ||
          hasModuleAccess('warehouse') ||
          hasModuleAccess('inventory')
        );
      }

      if (key === 'crm') {
        return (
          hasModuleAccess('crm') ||
          hasModuleAccess('sales')
        );
      }

      // Dashboard tile "Inventory" ↔ RBAC module "inventory" (+ legacy warehouse)
      if (key === 'inventory' || key === 'warehouse') {
        return hasModuleAccess('inventory') || hasModuleAccess('warehouse');
      }

      return hasModuleAccess(key);
    },
    [user, admin, effectiveMap, hasModuleAccess]
  );

  /** Legacy helper for backward compatibility */
  const hasSubPageAccess = (module: string, subPage: string): boolean => {
    if (!user) return false;
    if (admin) return true;

    const modules = moduleKeyCandidates(module);
    const resources = resolveSubPageResources(module, subPage);

    for (const mod of modules) {
      for (const resource of resources) {
        const modernKey = `${mod}.${resource}.view`;
        if (effectiveMap[modernKey] !== undefined) {
          return effectiveMap[modernKey].granted;
        }
      }
    }

    // If this module already uses modern RBAC keys, do not fall back to ambiguous
    // legacy page names like bare "refunds" (would leak Sales Refunds into Purchases).
    const hasModernModulePerms = Object.keys(effectiveMap).some((k) =>
      modules.some((m) => k.startsWith(`${m}.`))
    );
    if (hasModernModulePerms) return false;

    const sub = subPage.toLowerCase().replace(/\s+/g, '-');
    const candidates = new Set<string>();
    for (const mod of modules) {
      for (const resource of resources) {
        const dashed = resource.replace(/_/g, '-');
        candidates.add(`${mod}-${dashed}`);
        candidates.add(`${mod}-${mod}-${dashed}`);
      }
      candidates.add(`${mod}-${sub}`);
    }

    const permission = user.permissions?.find((p) =>
      candidates.has(p.page.toLowerCase())
    );
    return permission?.canView || false;
  };

  const hasAnyModuleAccess = (): boolean => {
    if (!user) return false;
    if (admin) return true;
    return !!(user.permissions && user.permissions.length > 0) || Object.values(effectiveMap).some((v) => v.granted);
  };

  const getScope = (permKey: string): string => {
    return scopesMap[permKey] || (admin ? 'ALL' : 'ALL');
  };

  return {
    user,
    loading,
    /** False until permissions are resolved — use this to avoid UI flash */
    ready,
    can,
    canWidget,
    getScope,
    hasPermission,
    hasModuleAccess,
    canAccessDashboardModule,
    hasSubPageAccess,
    hasAnyModuleAccess,
    isAdmin: admin,
    canViewRegisteredUsers: canViewRegisteredUsers(user?.email),
    reload: () => loadUserData(true),
  };
}
