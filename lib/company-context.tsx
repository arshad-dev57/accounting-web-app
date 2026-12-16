'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { API_BASE_URL } from '../app/lib/constants';
import {
  extractTenantSlugFromHost,
  isTenantHostEnvironment,
  tenantAppUrl,
} from './tenant-host';

export const ALL_COMPANIES_VALUE = '__all__';
export const COMPANY_STORAGE_KEY = 'bisonstechs_active_company_id';
export const COMPANIES_CACHE_KEY = 'bisonstechs_companies_cache';

export type ManufacturingWorkflow = 'STANDARD' | 'TEXTILE_WEAVING';

export type CompanySummary = {
  id: string;
  name: string;
  /** Tenant subdomain slug — acme.bisonstechs.com */
  slug?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  website?: string | null;
  taxRegistrationNumber?: string | null;
  logo?: string | null;
  businessType?: string | null;
  isActive?: boolean;
  membershipRole?: string;
  isOwner?: boolean;
  isPrimary?: boolean;
  subscriptionPlan?: string;
  subscriptionStatus?: string;
  productTier?: string | null;
  trialEndDate?: string | null;
  subscriptionEndDate?: string | null;
  /** STANDARD = ERPNext manufacturing; TEXTILE_WEAVING = Yadgar weaving module */
  manufacturingWorkflow?: ManufacturingWorkflow | string | null;
  isSandbox?: boolean;
  createdAt?: string | null;
};

export function isTextileWeavingCompany(
  company?: Pick<CompanySummary, 'manufacturingWorkflow'> | null
): boolean {
  return String(company?.manufacturingWorkflow || 'STANDARD') === 'TEXTILE_WEAVING';
}

type CompaniesCachePayload = {
  companies: CompanySummary[];
  activeCompanyId?: string;
  updatedAt?: number;
};

type CompanyContextValue = {
  companies: CompanySummary[];
  activeCompanyId: string;
  activeCompany: CompanySummary | null;
  isAllCompanies: boolean;
  loading: boolean;
  error: string;
  /** Returns true when a cross-subdomain navigation was started (caller must not reload). */
  setActiveCompanyId: (id: string) => void | Promise<boolean>;
  refresh: () => Promise<void>;
  createCompany: (
    payload: Record<string, unknown>
  ) => Promise<{ company: CompanySummary; navigated: boolean }>;
};

const CompanyContext = createContext<CompanyContextValue | null>(null);

function cookieDomainAttr(): string {
  if (typeof window === 'undefined') return '';
  const configured =
    process.env.NEXT_PUBLIC_COOKIE_DOMAIN?.trim() ||
    (process.env.NODE_ENV === 'production' ? '.bisonstechs.com' : '');
  if (!configured) return '';
  const host = window.location.hostname.toLowerCase();
  const d = configured.replace(/^\./, '').toLowerCase();
  if (host === d || host.endsWith(`.${d}`)) return `; Domain=${configured.startsWith('.') ? configured : `.${d}`}`;
  return '';
}

function authHeaders(): HeadersInit {
  const token =
    typeof window !== 'undefined'
      ? localStorage.getItem('auth_token') || ''
      : '';
  const companyId =
    typeof window !== 'undefined'
      ? localStorage.getItem(COMPANY_STORAGE_KEY) || ''
      : '';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;
  if (typeof window !== 'undefined') {
    const slug = extractTenantSlugFromHost(window.location.host);
    if (slug) headers['X-Company-Slug'] = slug;
  }
  return headers;
}

export function getStoredCompanyId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(COMPANY_STORAGE_KEY);
}

export function setStoredCompanyId(id: string | null) {
  if (typeof window === 'undefined') return;
  if (!id) localStorage.removeItem(COMPANY_STORAGE_KEY);
  else localStorage.setItem(COMPANY_STORAGE_KEY, id);
  try {
    const domain = cookieDomainAttr();
    document.cookie = `active_company_id=${encodeURIComponent(id || '')}; path=/; SameSite=Lax; max-age=31536000${domain}`;
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event('active-company-changed'));
}

function readCompaniesCache(): CompaniesCachePayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(COMPANIES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CompaniesCachePayload;
    if (!Array.isArray(parsed?.companies)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCompaniesCache(companies: CompanySummary[], activeCompanyId: string) {
  if (typeof window === 'undefined') return;
  try {
    const payload: CompaniesCachePayload = {
      companies,
      activeCompanyId,
      updatedAt: Date.now(),
    };
    localStorage.setItem(COMPANIES_CACHE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota */
  }
}

function clearCompaniesCache() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(COMPANIES_CACHE_KEY);
  } catch {
    /* ignore */
  }
}

function initialFromCache(): {
  companies: CompanySummary[];
  activeCompanyId: string;
  hasCache: boolean;
} {
  if (typeof window === 'undefined') {
    return { companies: [], activeCompanyId: '', hasCache: false };
  }
  const token = localStorage.getItem('auth_token');
  if (!token) {
    return { companies: [], activeCompanyId: '', hasCache: false };
  }
  const cached = readCompaniesCache();
  const storedId = getStoredCompanyId() || cached?.activeCompanyId || '';
  if (cached?.companies?.length) {
    return {
      companies: cached.companies,
      activeCompanyId: storedId,
      hasCache: true,
    };
  }
  if (storedId) {
    return { companies: [], activeCompanyId: storedId, hasCache: false };
  }
  return { companies: [], activeCompanyId: '', hasCache: false };
}

export function CompanyProvider({ children }: { children: React.ReactNode }) {
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [activeCompanyId, setActiveId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hydrated, setHydrated] = useState(false);

  // Instant local restore before paint — avoids "Loading…" flash in header
  React.useLayoutEffect(() => {
    const boot = initialFromCache();
    if (boot.hasCache || boot.activeCompanyId) {
      setCompanies(boot.companies);
      setActiveId(boot.activeCompanyId);
      if (boot.hasCache) setLoading(false);
    }
    setHydrated(true);
  }, []);

  const applySelection = useCallback((list: CompanySummary[], preferred: string | null) => {
    // Prefer company matching current subdomain when present
    if (typeof window !== 'undefined') {
      const hostSlug = extractTenantSlugFromHost(window.location.host);
      if (hostSlug) {
        const match = list.find(
          (c) => String(c.slug || '').toLowerCase() === hostSlug
        );
        if (match) {
          setActiveId(match.id);
          setStoredCompanyId(match.id);
          writeCompaniesCache(list, match.id);
          return;
        }
      }
    }
    if (preferred === ALL_COMPANIES_VALUE) {
      setActiveId(ALL_COMPANIES_VALUE);
      setStoredCompanyId(ALL_COMPANIES_VALUE);
      writeCompaniesCache(list, ALL_COMPANIES_VALUE);
      return;
    }
    if (preferred && list.some((c) => c.id === preferred)) {
      setActiveId(preferred);
      setStoredCompanyId(preferred);
      writeCompaniesCache(list, preferred);
      return;
    }
    const primary = list.find((c) => c.isPrimary) || list[0];
    const id = primary?.id || '';
    setActiveId(id);
    setStoredCompanyId(id || null);
    writeCompaniesCache(list, id);
  }, []);

  const refresh = useCallback(async () => {
    setError('');
    try {
      const token = localStorage.getItem('auth_token');
      if (!token) {
        setCompanies([]);
        setActiveId('');
        clearCompaniesCache();
        setLoading(false);
        return;
      }
      const res = await fetch(`${API_BASE_URL}/api/companies/mine`, {
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || 'Failed to load companies');
      const list = (json.data?.companies || []) as CompanySummary[];
      setCompanies(list);
      const stored = getStoredCompanyId();
      applySelection(list, stored || json.data?.activeCompanyId || null);
    } catch (e: unknown) {
      // Keep cached companies visible if network refresh fails
      setError(e instanceof Error ? e.message : 'Failed to load companies');
    } finally {
      setLoading(false);
    }
  }, [applySelection]);

  useEffect(() => {
    if (!hydrated) return;
    void (async () => {
      if (typeof window !== 'undefined' && !localStorage.getItem('auth_token')) {
        try {
          const { hydrateAuthFromSession } = await import('./auth-session-hydrate');
          await hydrateAuthFromSession();
        } catch {
          /* ignore */
        }
      }
      await refresh();
    })();
  }, [hydrated, refresh]);

  const setActiveCompanyId = useCallback(
    async (id: string): Promise<boolean> => {
      setActiveId(id);
      setStoredCompanyId(id);
      writeCompaniesCache(companies, id);

      let navigateToSlug: string | null = null;

      // Persist preferred company so POS / other clients follow the same active company
      if (id && id !== ALL_COMPANIES_VALUE) {
        const token =
          typeof window !== 'undefined'
            ? localStorage.getItem('auth_token') || ''
            : '';
        if (token) {
          try {
            await fetch(`${API_BASE_URL}/api/companies/active`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                'X-Company-Id': id,
              },
              body: JSON.stringify({ companyId: id }),
            });
          } catch {
            /* local switch still works even if persist fails */
          }
        }

        // Tenant hosts: move to that company's subdomain when slug differs.
        // Callers must not reload() after this — reload cancels the navigation
        // and applySelection snaps active company back to the old host slug.
        if (typeof window !== 'undefined' && isTenantHostEnvironment()) {
          const target = companies.find((c) => c.id === id);
          const slug = target?.slug ? String(target.slug).toLowerCase() : '';
          if (slug) {
            const current = extractTenantSlugFromHost(window.location.host);
            if (current !== slug) {
              navigateToSlug = slug;
            }
          }
        }
      }

      // Clear warehouse + legacy FY globals — both are company-scoped
      try {
        localStorage.removeItem('selected_location_id');
        localStorage.removeItem('cached_locations');
        // Legacy (non-company) FY keys — per-company keys stay so revisit restores selection
        localStorage.removeItem('selected_fiscal_year_id');
        localStorage.removeItem('cached_fiscal_years');
        window.dispatchEvent(new Event('locations-cache-changed'));
        window.dispatchEvent(new Event('active-company-changed'));
      } catch {
        /* ignore */
      }

      if (navigateToSlug && typeof window !== 'undefined') {
        window.location.assign(
          tenantAppUrl(
            navigateToSlug,
            window.location.pathname + window.location.search
          )
        );
        return true;
      }

      return false;
    },
    [companies]
  );

  const createCompany = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch(`${API_BASE_URL}/api/companies`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || 'Failed to create company');
      const created = json.data as CompanySummary;
      await refresh();
      const navigated = await setActiveCompanyId(created.id);
      return { company: created, navigated };
    },
    [refresh, setActiveCompanyId]
  );

  const activeCompany = useMemo(() => {
    if (activeCompanyId === ALL_COMPANIES_VALUE) return null;
    return companies.find((c) => c.id === activeCompanyId) || null;
  }, [companies, activeCompanyId]);

  const value = useMemo(
    () => ({
      companies,
      activeCompanyId,
      activeCompany,
      isAllCompanies: activeCompanyId === ALL_COMPANIES_VALUE,
      loading,
      error,
      setActiveCompanyId,
      refresh,
      createCompany,
    }),
    [
      companies,
      activeCompanyId,
      activeCompany,
      loading,
      error,
      setActiveCompanyId,
      refresh,
      createCompany,
    ]
  );

  return <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>;
}

export function useCompany() {
  const ctx = useContext(CompanyContext);
  if (!ctx) {
    throw new Error('useCompany must be used within CompanyProvider');
  }
  return ctx;
}

export function useCompanyOptional() {
  return useContext(CompanyContext);
}
