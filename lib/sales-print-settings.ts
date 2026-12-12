import { REPORT_LAYOUT_OPTIONS } from './print-layout-options';

export const SALES_PRINT_LAYOUTS = [
  { value: 'sales_tax', label: 'Sales Tax Invoice', description: 'Existing tax invoice format' },
  ...REPORT_LAYOUT_OPTIONS,
] as const;

export type SalesPrintLayout = (typeof SALES_PRINT_LAYOUTS)[number]['value'];
const CACHE_KEY = 'sales_print_layout';
let saveRevision = 0;

function isSalesPrintLayout(value: unknown): value is SalesPrintLayout {
  return SALES_PRINT_LAYOUTS.some((option) => option.value === value);
}

function sessionScope() {
  if (typeof window === 'undefined') return null;
  try {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const id = user?.id || user?._id;
    return id && localStorage.getItem('auth_token')
      ? JSON.stringify([String(id), String(user.companyId || user.company?.id || '')])
      : null;
  } catch {
    return null;
  }
}

export async function requestSalesPrintLayout(layout?: SalesPrintLayout, signal?: AbortSignal): Promise<SalesPrintLayout | null> {
  const scope = sessionScope();
  const revision = saveRevision;
  const response = await fetch('/api/pdf-report-settings/sales-layout', {
    method: layout ? 'PUT' : 'GET',
    ...(layout ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layout }) } : {}),
    cache: 'no-store',
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    if (response.status === 401 || response.status === 403) {
      clearCachedLayout(scope);
    }
    throw new Error(result?.message || 'Could not sync Sales print layout');
  }
  if (scope && scope !== sessionScope()) throw new Error('The signed-in account changed');

  const saved = isSalesPrintLayout(result.data?.layout) ? result.data.layout : null;
  if (layout) saveRevision += 1;
  if (!layout && revision !== saveRevision) return cachedLayout(scope);
  if (scope) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ scope, layout: saved }));
    } catch {
      // Printing can still use the settings returned by the server.
    }
  }
  return saved;
}

function clearCachedLayout(scope: string | null) {
  if (!scope || scope !== sessionScope()) return;
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // Storage can be unavailable.
  }
}

function cachedLayout(scope: string | null) {
  if (!scope || scope !== sessionScope()) return null;
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return cached?.scope === scope && isSalesPrintLayout(cached.layout) ? cached.layout : null;
  } catch {
    return null;
  }
}

export async function resolveSalesPrintLayout() {
  const scope = sessionScope();
  try {
    return await requestSalesPrintLayout(undefined, AbortSignal.timeout(5000));
  } catch {
    return cachedLayout(scope);
  }
}
