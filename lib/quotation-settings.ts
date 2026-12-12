// lib/quotation-settings.ts — letterhead / bank / closing for quotation print

export const QUOTATION_SETTINGS_KEY = 'quotation_settings';

export type QuotationSettings = {
  id?: string;
  companyName: string;
  companyAddress: string;
  /** T: line 1 */
  phonePrimary: string;
  /** T: line 2 */
  phoneSecondary: string;
  /** T: line 3 */
  phoneTertiary: string;
  /** F: fax */
  faxNumber: string;
  emailPrimary: string;
  emailSecondary: string;
  website: string;
  logo: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  gstNumber: string;
  ntnNumber: string;
  gstNote: string;
  openingTextDefault: string;
  validityDefault: string;
  deliveryDefault: string;
  advanceDefault: string;
  exclusionsDefault: string;
  warrantyDefault: string;
  closingFor: string;
  signatoryName: string;
  signatoryTitle: string;
  signatoryCell: string;
  updatedAt?: string;
};

export const DEFAULT_QUOTATION_SETTINGS: QuotationSettings = {
  companyName: '',
  companyAddress: '',
  phonePrimary: '',
  phoneSecondary: '',
  phoneTertiary: '',
  faxNumber: '',
  emailPrimary: '',
  emailSecondary: '',
  website: '',
  logo: '',
  bankName: '',
  accountTitle: '',
  accountNumber: '',
  gstNumber: '',
  ntnNumber: '',
  gstNote: 'GST will be added on Actual Amount',
  openingTextDefault:
    'Good Day, Refer to your e-mail We are pleased to offer our best competitive prices of the following.',
  validityDefault: '07 Days',
  deliveryDefault: '01 Week (Ex. Works)',
  advanceDefault: '80% Advance & 20% Before Delivery',
  exclusionsDefault: 'All Civil, Electrical & Plumbing works',
  warrantyDefault:
    'We cover a warranty of 05 years for material & workmanship and 01 year for motors. The above mentioned prices are for the complete unit as shown in the picture. Any changes in specifications will be charged accordingly.',
  closingFor: '',
  signatoryName: '',
  signatoryTitle: '',
  signatoryCell: '',
};

export function normalizeQuotationSettings(
  raw: Partial<QuotationSettings> | Record<string, unknown> | null | undefined
): QuotationSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_QUOTATION_SETTINGS };
  const src = raw as Record<string, unknown>;
  return {
    id: src.id ? String(src.id) : undefined,
    companyName: String(src.companyName ?? ''),
    companyAddress: String(src.companyAddress ?? ''),
    phonePrimary: String(src.phonePrimary ?? ''),
    phoneSecondary: String(src.phoneSecondary ?? ''),
    phoneTertiary: String(src.phoneTertiary ?? ''),
    faxNumber: String(src.faxNumber ?? ''),
    emailPrimary: String(src.emailPrimary ?? ''),
    emailSecondary: String(src.emailSecondary ?? ''),
    website: String(src.website ?? ''),
    logo: String(src.logo ?? ''),
    bankName: String(src.bankName ?? ''),
    accountTitle: String(src.accountTitle ?? ''),
    accountNumber: String(src.accountNumber ?? ''),
    gstNumber: String(src.gstNumber ?? ''),
    ntnNumber: String(src.ntnNumber ?? ''),
    gstNote:
      String(src.gstNote || '').trim() || DEFAULT_QUOTATION_SETTINGS.gstNote,
    openingTextDefault:
      String(src.openingTextDefault || '').trim() ||
      DEFAULT_QUOTATION_SETTINGS.openingTextDefault,
    validityDefault:
      String(src.validityDefault || '').trim() ||
      DEFAULT_QUOTATION_SETTINGS.validityDefault,
    deliveryDefault:
      String(src.deliveryDefault || '').trim() ||
      DEFAULT_QUOTATION_SETTINGS.deliveryDefault,
    advanceDefault:
      String(src.advanceDefault || '').trim() ||
      DEFAULT_QUOTATION_SETTINGS.advanceDefault,
    exclusionsDefault:
      String(src.exclusionsDefault || '').trim() ||
      DEFAULT_QUOTATION_SETTINGS.exclusionsDefault,
    warrantyDefault:
      String(src.warrantyDefault || '').trim() ||
      DEFAULT_QUOTATION_SETTINGS.warrantyDefault,
    closingFor: String(src.closingFor ?? ''),
    signatoryName: String(src.signatoryName ?? ''),
    signatoryTitle: String(src.signatoryTitle ?? ''),
    signatoryCell: String(src.signatoryCell ?? ''),
    updatedAt: src.updatedAt ? String(src.updatedAt) : undefined,
  };
}

export function loadQuotationSettingsLocal(): QuotationSettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(QUOTATION_SETTINGS_KEY);
    if (!raw) return null;
    return normalizeQuotationSettings(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveQuotationSettingsLocal(settings: QuotationSettings): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(
    QUOTATION_SETTINGS_KEY,
    JSON.stringify({ ...settings, updatedAt: new Date().toISOString() })
  );
}

let quotationSettingsInflight: Promise<QuotationSettings> | null = null;
let quotationSettingsFetchedAt = 0;
const QUOTATION_SETTINGS_TTL_MS = 30_000;

/**
 * Always prefer server settings for print (other browser/laptop sync).
 * Caches into localStorage; revalidates at most every 30s per tab.
 */
export async function ensureQuotationSettings(opts?: {
  force?: boolean;
  signal?: AbortSignal;
}): Promise<QuotationSettings> {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_QUOTATION_SETTINGS };
  }

  const now = Date.now();
  const token = localStorage.getItem('auth_token');
  const local = loadQuotationSettingsLocal();
  if (
    !opts?.force &&
    local &&
    quotationSettingsFetchedAt > 0 &&
    now - quotationSettingsFetchedAt < QUOTATION_SETTINGS_TTL_MS
  ) {
    return local;
  }

  if (quotationSettingsInflight) return quotationSettingsInflight;

  quotationSettingsInflight = (async () => {
    try {
      const response = await fetch('/api/quotation-settings', {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: opts?.signal,
      });
      const result = await response.json().catch(() => null);
      if (token !== localStorage.getItem('auth_token')) return { ...DEFAULT_QUOTATION_SETTINGS };
      if (response.ok && result?.success && result.data) {
        const normalized = normalizeQuotationSettings(result.data);
        saveQuotationSettingsLocal(normalized);
        quotationSettingsFetchedAt = Date.now();
        return normalized;
      }
    } catch (e) {
      console.warn('Quotation settings API sync failed; using local cache', e);
    } finally {
      quotationSettingsInflight = null;
    }
    return local || { ...DEFAULT_QUOTATION_SETTINGS };
  })();

  return quotationSettingsInflight;
}
