import { REPORT_LAYOUT_OPTIONS } from './print-layout-options';
import {
  DEFAULT_PDF_REPORT_SETTINGS,
  normalizePdfReportSettings,
  suggestFromUserProfile,
  type PdfReportSettings,
} from './pdf-report-settings';

export const PURCHASE_PRINT_LAYOUTS = [
  { value: 'purchase', label: 'Classic', description: 'Boxed parties and detailed item totals' },
  ...REPORT_LAYOUT_OPTIONS,
] as const;

export type PurchasePrintLayout = typeof PURCHASE_PRINT_LAYOUTS[number]['value'];

export const DEFAULT_PURCHASE_PRINT_SETTINGS = purchaseFields(DEFAULT_PDF_REPORT_SETTINGS);
export type PurchasePrintSettings = ReturnType<typeof purchaseFields>;

const PURCHASE_PRINT_SETTINGS_URL = '/api/pdf-report-settings/purchase';
const PURCHASE_PRINT_SETTINGS_KEY = 'purchase_print_settings';

let saveRevision = 0;

function cacheScope(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!localStorage.getItem('auth_token')) return null;
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const id = user?.id || user?._id;
    return id ? JSON.stringify([String(id), String(user.companyId || user.company?.id || '')]) : null;
  } catch {
    return null;
  }
}

function loadCachedSettings(scope: string | null): PurchasePrintSettings | null {
  if (!scope) return null;
  try {
    const entry = JSON.parse(localStorage.getItem(PURCHASE_PRINT_SETTINGS_KEY) || 'null');
    if (entry?.scope === scope && entry.settings) return normalizePurchaseSettings(entry.settings);
  } catch {
    // The next successful fetch can replace an unreadable cache.
  }
  return null;
}

function cacheSettings(scope: string | null, settings: PurchasePrintSettings) {
  if (!scope) return;
  try {
    localStorage.setItem(PURCHASE_PRINT_SETTINGS_KEY, JSON.stringify({ scope, settings }));
  } catch {
    // The server response is still usable if browser storage is full or unavailable.
  }
}

class PurchaseSettingsRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function requestPurchasePrintSettings(
  form?: FormData,
  signal?: AbortSignal
): Promise<PurchasePrintSettings> {
  const scope = cacheScope();
  const revision = saveRevision;
  const response = await fetch(PURCHASE_PRINT_SETTINGS_URL, {
    method: form ? 'PUT' : 'GET',
    body: form,
    cache: 'no-store',
    signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success || !result.data) {
    throw new PurchaseSettingsRequestError(
      result?.message || (form ? 'Could not save purchase print settings' : 'Could not load purchase print settings'),
      response.ok ? 502 : response.status
    );
  }

  if (scope && scope !== cacheScope()) {
    throw new PurchaseSettingsRequestError('The signed-in account changed. Please try again.', 401);
  }
  const settings = result.data.id
    ? normalizePurchaseSettings(result.data)
    : purchaseFields({ ...DEFAULT_PDF_REPORT_SETTINGS, ...suggestFromUserProfile() });
  if (form) saveRevision += 1;
  if (!form && revision !== saveRevision) {
    return loadCachedSettings(scope) || settings;
  }
  cacheSettings(scope, settings);
  return settings;
}

export async function loadPurchasePrintSettingsForPrint(): Promise<PurchasePrintSettings> {
  const scope = cacheScope();
  try {
    return await requestPurchasePrintSettings(undefined, AbortSignal.timeout(5000));
  } catch (error) {
    if (error instanceof PurchaseSettingsRequestError && error.status < 500) throw error;
    const cached = scope === cacheScope() ? loadCachedSettings(scope) : null;
    if (cached) return cached;
    throw error;
  }
}

function normalizePurchaseSettings(raw: Record<string, unknown>): PurchasePrintSettings {
  const normalized = normalizePdfReportSettings(raw);
  return purchaseFields({
    ...normalized,
    layout: typeof raw.layout === 'string' ? raw.layout : 'purchase',
    footerText: typeof raw.footerText === 'string' ? raw.footerText : normalized.footerText,
  });
}

function purchaseFields(normalized: PdfReportSettings) {
  return {
    id: normalized.id,
    layout: PURCHASE_PRINT_LAYOUTS.find(({ value }) => value === normalized.layout)?.value || 'purchase',
    updatedAt: normalized.updatedAt,
    companyName: normalized.companyName,
    companyAddress: normalized.companyAddress,
    companyPhone: normalized.companyPhone,
    strn: normalized.strn,
    ntn: normalized.ntn,
    logo: normalized.logo,
    signature: normalized.signature,
    footerText: normalized.footerText,
    showLogo: normalized.showLogo,
    showSignature: normalized.showSignature,
    showPageNumbers: normalized.showPageNumbers,
  };
}
