// lib/pdf-report-settings.ts
// Mirrors Flutter PdfReportSettingsController local cache (prefsKey: pdf_report_settings)

export const PDF_REPORT_SETTINGS_KEY = 'pdf_report_settings';

export const FBR_LOGO_PATH = '/fbr-digital-invoicing.png';

export type PdfReportSettings = {
  id?: string;
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  strn: string;
  ntn: string;
  logo: string;
  signature: string;
  showLogo: boolean;
  showSignature: boolean;
  showCompanyName: boolean;
  showAddress: boolean;
  showPageNumbers: boolean;
  fbrEnabled: boolean;
  /** classic / modern / minimal = general reports; sales_tax = FBR-style sales invoice */
  layout: 'classic' | 'modern' | 'minimal' | 'sales_tax' | string;
  logoPosition: 'left' | 'center' | 'right' | string;
  headerSubtitle: string;
  footerText: string;
  accentColor: string;
  signatureLabel: string;
  fbrTestingNumber: string;
  updatedAt?: string;
};

export const DEFAULT_PDF_REPORT_SETTINGS: PdfReportSettings = {
  companyName: '',
  companyAddress: '',
  companyPhone: '',
  strn: '',
  ntn: '',
  logo: '',
  signature: '',
  showLogo: true,
  showSignature: true,
  showCompanyName: true,
  showAddress: true,
  showPageNumbers: true,
  fbrEnabled: false,
  layout: 'classic',
  logoPosition: 'left',
  headerSubtitle: '',
  footerText: 'Confidential - For Internal Use Only',
  accentColor: '#014582',
  signatureLabel: 'Authorized Signature',
  fbrTestingNumber: '',
};

export function normalizePdfReportSettings(
  raw: Partial<PdfReportSettings> | Record<string, unknown> | null | undefined
): PdfReportSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PDF_REPORT_SETTINGS };
  }

  const asRecord = raw as Record<string, unknown>;
  const nested =
    asRecord.pdfReport && typeof asRecord.pdfReport === 'object'
      ? (asRecord.pdfReport as Record<string, unknown>)
      : {};

  const src = { ...asRecord, ...nested };

  const layouts = ['classic', 'modern', 'minimal', 'sales_tax'];
  const positions = ['left', 'center', 'right'];
  const layout = String(src.layout || 'classic');
  const logoPosition = String(src.logoPosition || 'left');
  const accent = String(src.accentColor || '#014582');

  return {
    id: src.id ? String(src.id) : undefined,
    companyName: String(src.companyName ?? ''),
    companyAddress: String(src.companyAddress ?? ''),
    companyPhone: String(src.companyPhone ?? ''),
    strn: String(src.strn ?? ''),
    ntn: String(src.ntn ?? ''),
    logo: String(src.logo ?? ''),
    signature: String(src.signature ?? ''),
    showLogo: src.showLogo !== false,
    showSignature: src.showSignature !== false,
    showCompanyName: src.showCompanyName !== false,
    showAddress: src.showAddress !== false,
    showPageNumbers: src.showPageNumbers !== false,
    fbrEnabled: src.fbrEnabled === true,
    layout: layouts.includes(layout) ? layout : 'classic',
    logoPosition: positions.includes(logoPosition) ? logoPosition : 'left',
    headerSubtitle: String(src.headerSubtitle ?? ''),
    footerText:
      String(src.footerText || '').trim() ||
      DEFAULT_PDF_REPORT_SETTINGS.footerText,
    accentColor: /^#[0-9A-Fa-f]{6}$/.test(accent) ? accent : '#014582',
    signatureLabel:
      String(src.signatureLabel || '').trim() ||
      DEFAULT_PDF_REPORT_SETTINGS.signatureLabel,
    fbrTestingNumber: String(src.fbrTestingNumber ?? ''),
    updatedAt: src.updatedAt ? String(src.updatedAt) : undefined,
  };
}

/** Same as Flutter persistFromLogin — cache after OTP/login. */
export function persistPdfReportSettingsFromLogin(raw: unknown): void {
  if (typeof window === 'undefined' || raw == null) return;
  try {
    if (typeof raw !== 'object') return;
    const map = raw as Record<string, unknown>;
    if (Object.keys(map).length === 0) return;

    const normalized = normalizePdfReportSettings(map);
    localStorage.setItem(
      PDF_REPORT_SETTINGS_KEY,
      JSON.stringify({
        ...normalized,
        updatedAt: normalized.updatedAt || new Date().toISOString(),
      })
    );
    console.log('✅ PDF report settings cached from login');
  } catch (e) {
    console.error('PDF settings login cache error:', e);
  }
}

export function loadPdfReportSettingsLocal(): PdfReportSettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PDF_REPORT_SETTINGS_KEY);
    if (!raw) return null;
    return normalizePdfReportSettings(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Suggest from user profile when PDF settings were never saved. */
export function suggestFromUserProfile(): Partial<PdfReportSettings> {
  if (typeof window === 'undefined') return {};
  try {
    const userRaw = localStorage.getItem('user');
    if (!userRaw) return {};
    const user = JSON.parse(userRaw);
    const bd = user?.businessDetails || {};
    return {
      companyName: user?.organizationName || '',
      companyAddress: user?.address || '',
      companyPhone: user?.contactNo || user?.phone || '',
      logo: bd?.logo || '',
      signature: bd?.signature || '',
      strn: bd?.strn || bd?.taxRegistrationNumber || '',
      ntn: bd?.ntn || bd?.taxId || '',
    };
  } catch {
    return {};
  }
}

export function savePdfReportSettingsLocal(settings: PdfReportSettings): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(
    PDF_REPORT_SETTINGS_KEY,
    JSON.stringify({
      ...settings,
      updatedAt: new Date().toISOString(),
    })
  );
}

export function clearPdfReportSettingsLocal(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(PDF_REPORT_SETTINGS_KEY);
}

let pdfReportSettingsInflight: Promise<PdfReportSettings> | null = null;
let pdfReportSettingsFetchedAt = 0;
const PDF_REPORT_SETTINGS_TTL_MS = 30_000;

/**
 * Sync PDF report settings from server so a new browser/laptop
 * gets the latest logo/layout without visiting Settings first.
 */
export async function ensurePdfReportSettings(opts?: {
  force?: boolean;
  signal?: AbortSignal;
}): Promise<PdfReportSettings> {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_PDF_REPORT_SETTINGS };
  }

  const now = Date.now();
  const token = localStorage.getItem('auth_token');
  const local = loadPdfReportSettingsLocal();
  if (
    !opts?.force &&
    local &&
    pdfReportSettingsFetchedAt > 0 &&
    now - pdfReportSettingsFetchedAt < PDF_REPORT_SETTINGS_TTL_MS
  ) {
    return local;
  }

  if (pdfReportSettingsInflight) return pdfReportSettingsInflight;

  pdfReportSettingsInflight = (async () => {
    try {
      const response = await fetch('/api/pdf-report-settings', {
        method: 'GET',
        cache: 'no-store',
        signal: opts?.signal,
      });
      const result = await response.json().catch(() => null);
      if (token !== localStorage.getItem('auth_token')) return { ...DEFAULT_PDF_REPORT_SETTINGS };
      if (response.ok && result?.success && result.data) {
        const normalized = normalizePdfReportSettings(result.data);
        savePdfReportSettingsLocal(normalized);
        pdfReportSettingsFetchedAt = Date.now();
        return normalized;
      }
    } catch (e) {
      console.warn('PDF report settings API sync failed; using local cache', e);
    } finally {
      pdfReportSettingsInflight = null;
    }
    return (
      local || {
        ...DEFAULT_PDF_REPORT_SETTINGS,
        ...suggestFromUserProfile(),
      }
    );
  })();

  return pdfReportSettingsInflight;
}
