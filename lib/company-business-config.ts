'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { useCompanyOptional } from '@/lib/company-context';

export type CompanyBusinessConfig = {
  id?: string | null;
  companyId?: string | null;
  operationalBusinessType: string;
  salesModel: 'standard' | 'installment' | 'both' | string;
  purchaseModel: 'standard' | 'installment' | string;
  installmentRevenuePolicy: string;
  allowChildConfigOverride: boolean;
  inheritedFromParent: boolean;
  sourceParentCompanyId?: string | null;
  canEdit?: boolean;
  capabilities?: {
    allowStandardSales: boolean;
    allowInstallmentSales: boolean;
    allowStandardPurchase: boolean;
    allowInstallmentPurchase: boolean;
    showInstallmentSalesUi: boolean;
    showInstallmentPurchaseUi: boolean;
  };
  parentPolicy?: {
    parentCompanyId: string;
    allowChildConfigOverride: boolean;
  } | null;
  options?: {
    operationalBusinessTypes: string[];
    salesModels: string[];
    purchaseModels: string[];
    installmentRevenuePolicies: string[];
  };
  warnings?: string[];
};

const DEFAULT_CONFIG: CompanyBusinessConfig = {
  operationalBusinessType: 'Other',
  salesModel: 'standard',
  purchaseModel: 'standard',
  installmentRevenuePolicy: 'full_on_sale',
  allowChildConfigOverride: true,
  inheritedFromParent: false,
  capabilities: {
    allowStandardSales: true,
    allowInstallmentSales: false,
    allowStandardPurchase: true,
    allowInstallmentPurchase: false,
    showInstallmentSalesUi: false,
    showInstallmentPurchaseUi: false,
  },
};

const CONFIG_TTL_MS = 30 * 60 * 1000;
let configCache: { companyId: string; data: CompanyBusinessConfig; at: number } | null = null;
let configInflight: Promise<CompanyBusinessConfig> | null = null;

export function invalidateCompanyBusinessConfigCache() {
  configCache = null;
  configInflight = null;
}

export async function fetchCompanyBusinessConfig(
  companyId?: string | null,
  force = false
): Promise<CompanyBusinessConfig> {
  const cid = companyId || 'default';
  if (
    !force &&
    configCache &&
    configCache.companyId === cid &&
    Date.now() - configCache.at < CONFIG_TTL_MS
  ) {
    return configCache.data;
  }
  if (!force && configInflight && configCache?.companyId === cid) {
    return configInflight;
  }

  configInflight = (async () => {
    const res = await apiClient.get('/api/companies/business-config');
    const data = res.data?.data || res.data;
    const merged = { ...DEFAULT_CONFIG, ...data };
    configCache = { companyId: cid, data: merged, at: Date.now() };
    return merged;
  })();

  try {
    return await configInflight;
  } finally {
    configInflight = null;
  }
}

export async function updateCompanyBusinessConfig(
  patch: Partial<CompanyBusinessConfig>
): Promise<CompanyBusinessConfig> {
  const res = await apiClient.patch('/api/companies/business-config', patch);
  const data = res.data?.data || res.data;
  const merged = {
    ...DEFAULT_CONFIG,
    ...data,
    warnings: res.data?.warnings || data?.warnings,
  };
  const cid = merged.companyId || configCache?.companyId || 'default';
  configCache = { companyId: String(cid), data: merged, at: Date.now() };
  return merged;
}

export function useCompanyBusinessConfig() {
  const company = useCompanyOptional();
  const activeId = company?.activeCompanyId || null;
  const [config, setConfig] = useState<CompanyBusinessConfig>(() => {
    if (
      activeId &&
      activeId !== 'all' &&
      configCache &&
      configCache.companyId === activeId &&
      Date.now() - configCache.at < CONFIG_TTL_MS
    ) {
      return configCache.data;
    }
    return DEFAULT_CONFIG;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    async (force = false) => {
      if (!activeId || activeId === 'all') {
        setConfig(DEFAULT_CONFIG);
        return;
      }
      // Warm cache — no loading spinner / no network
      if (
        !force &&
        configCache &&
        configCache.companyId === activeId &&
        Date.now() - configCache.at < CONFIG_TTL_MS
      ) {
        setConfig(configCache.data);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await fetchCompanyBusinessConfig(activeId, force);
        setConfig(data);
      } catch (err: unknown) {
        const message =
          err && typeof err === 'object' && 'response' in err
            ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (err as any).response?.data?.message || 'Failed to load business configuration'
            : 'Failed to load business configuration';
        setError(String(message));
        setConfig(DEFAULT_CONFIG);
      } finally {
        setLoading(false);
      }
    },
    [activeId]
  );

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  useEffect(() => {
    const onCompany = () => {
      invalidateCompanyBusinessConfigCache();
      void refresh(true);
    };
    window.addEventListener('active-company-changed', onCompany);
    return () => window.removeEventListener('active-company-changed', onCompany);
  }, [refresh]);

  return {
    config,
    loading,
    error,
    refresh: () => refresh(true),
    setConfig,
    showInstallmentSalesUi: Boolean(config.capabilities?.showInstallmentSalesUi),
    showInstallmentPurchaseUi: Boolean(config.capabilities?.showInstallmentPurchaseUi),
    allowInstallmentSales: Boolean(config.capabilities?.allowInstallmentSales),
    allowStandardSales: config.capabilities?.allowStandardSales !== false,
  };
}

export { DEFAULT_CONFIG };
