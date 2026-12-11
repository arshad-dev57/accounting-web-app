'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Loader2,
  Save,
  Trash2,
  Upload,
  PenLine,
  Building2,
  LayoutTemplate,
  ToggleLeft,
  Palette,
  Eraser,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
  DEFAULT_PDF_REPORT_SETTINGS,
  FBR_LOGO_PATH,
  loadPdfReportSettingsLocal,
  normalizePdfReportSettings,
  savePdfReportSettingsLocal,
  suggestFromUserProfile,
  type PdfReportSettings,
} from '../../../lib/pdf-report-settings';

const LAYOUTS = [
  { value: 'classic', label: 'Classic' },
  { value: 'modern', label: 'Modern' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'sales_tax', label: 'Sales Tax Invoice' },
] as const;

const LOGO_POSITIONS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
] as const;

const ACCENT_PRESETS = [
  '#014582',
  '#0FA3E0',
  '#1B4332',
  '#7F1D1D',
  '#4A044E',
  '#0F172A',
  '#1088dd',
];

export default function PdfReportSettingsPage() {
  const [settings, setSettings] = useState<PdfReportSettings>({
    ...DEFAULT_PDF_REPORT_SETTINGS,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncedFromPrefs, setSyncedFromPrefs] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [signaturePreview, setSignaturePreview] = useState('');
  const [signatureMode, setSignatureMode] = useState<'upload' | 'draw'>('upload');

  const logoInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bootstrap = async () => {
    try {
      setLoading(true);

      const local = loadPdfReportSettingsLocal();
      if (local) {
        setSettings(local);
        setLogoPreview(local.logo || '');
        setSignaturePreview(local.signature || '');
        setSyncedFromPrefs(true);
      } else {
        const suggested = suggestFromUserProfile();
        setSettings((prev) => ({
          ...prev,
          companyName: suggested.companyName || '',
          companyAddress: suggested.companyAddress || '',
          companyPhone: suggested.companyPhone || '',
          strn: suggested.strn || '',
          ntn: suggested.ntn || '',
          logo: suggested.logo || '',
          signature: suggested.signature || '',
        }));
        setLogoPreview(suggested.logo || '');
        setSignaturePreview(suggested.signature || '');
        setSyncedFromPrefs(true);
      }

      await refreshFromApi();
    } finally {
      setLoading(false);
    }
  };

  const refreshFromApi = async () => {
    try {
      const response = await fetch('/api/pdf-report-settings');
      const result = await response.json();
      if (!result.success || !result.data) return;

      const data = normalizePdfReportSettings(result.data);
      const hasSaved =
        !!data.id ||
        !!data.logo ||
        !!data.signature ||
        !!data.companyName ||
        !!data.companyPhone ||
        !!data.strn ||
        !!data.ntn ||
        (data.footerText &&
          data.footerText !== DEFAULT_PDF_REPORT_SETTINGS.footerText);

      if (hasSaved || data.id) {
        setSettings(data);
        setLogoPreview(data.logo || '');
        setSignaturePreview(data.signature || '');
        savePdfReportSettingsLocal(data);
        setSyncedFromPrefs(true);
      }
    } catch (e) {
      console.error('PDF settings API load error:', e);
    }
  };

  const update = <K extends keyof PdfReportSettings>(
    key: K,
    value: PdfReportSettings[K]
  ) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const onPickLogo = (file: File | null) => {
    if (!file) return;
    setLogoFile(file);
    const url = URL.createObjectURL(file);
    setLogoPreview(url);
    update('logo', url);
  };

  const onPickSignature = (file: File | null) => {
    if (!file) return;
    setSignatureFile(file);
    const url = URL.createObjectURL(file);
    setSignaturePreview(url);
    update('signature', url);
  };

  const onDrawSignature = (dataUrl: string) => {
    setSignatureFile(null);
    setSignaturePreview(dataUrl);
    update('signature', dataUrl);
    if (signatureInputRef.current) signatureInputRef.current.value = '';
  };

  const clearLogo = () => {
    setLogoFile(null);
    setLogoPreview('');
    update('logo', '');
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const clearSignature = () => {
    setSignatureFile(null);
    setSignaturePreview('');
    update('signature', '');
    if (signatureInputRef.current) signatureInputRef.current.value = '';
  };

  const handleSave = async () => {
    try {
      setSaving(true);

      const form = new FormData();
      form.append('companyName', settings.companyName.trim());
      form.append('companyAddress', settings.companyAddress.trim());
      form.append('companyPhone', settings.companyPhone.trim());
      form.append('strn', settings.strn.trim());
      form.append('ntn', settings.ntn.trim());
      form.append('showLogo', String(settings.showLogo));
      form.append('showSignature', String(settings.showSignature));
      form.append('showCompanyName', String(settings.showCompanyName));
      form.append('showAddress', String(settings.showAddress));
      form.append('showPageNumbers', String(settings.showPageNumbers));
      form.append('fbrEnabled', String(settings.fbrEnabled));
      form.append('layout', settings.layout);
      form.append('logoPosition', settings.logoPosition);
      form.append('headerSubtitle', settings.headerSubtitle.trim());
      form.append(
        'footerText',
        settings.footerText.trim() || DEFAULT_PDF_REPORT_SETTINGS.footerText
      );
      form.append('accentColor', settings.accentColor);
      form.append(
        'signatureLabel',
        settings.signatureLabel.trim() ||
          DEFAULT_PDF_REPORT_SETTINGS.signatureLabel
      );
      form.append('fbrTestingNumber', settings.fbrTestingNumber.trim());

      const keepUrl = (value?: string) =>
        Boolean(
          value &&
            (value.startsWith('http://') ||
              value.startsWith('https://') ||
              value.startsWith('data:'))
        );
      const dataUrlToFile = async (dataUrl: string, filename: string) => {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        return new File([blob], filename, { type: blob.type || 'image/png' });
      };

      if (logoFile) {
        form.append('logo', logoFile);
      } else if (settings.logo.startsWith('data:')) {
        form.append('logo', await dataUrlToFile(settings.logo, 'logo.png'));
      } else if (keepUrl(settings.logo)) {
        form.append('logo', settings.logo);
      }

      if (signatureFile) {
        form.append('signature', signatureFile);
      } else if (settings.signature.startsWith('data:')) {
        form.append(
          'signature',
          await dataUrlToFile(settings.signature, 'signature.png')
        );
      } else if (keepUrl(settings.signature)) {
        form.append('signature', settings.signature);
      }

      const localPayload = {
        ...settings,
        companyName: settings.companyName.trim(),
        companyAddress: settings.companyAddress.trim(),
        companyPhone: settings.companyPhone.trim(),
        strn: settings.strn.trim(),
        ntn: settings.ntn.trim(),
        fbrTestingNumber: settings.fbrTestingNumber.trim(),
        footerText:
          settings.footerText.trim() || DEFAULT_PDF_REPORT_SETTINGS.footerText,
        signatureLabel:
          settings.signatureLabel.trim() ||
          DEFAULT_PDF_REPORT_SETTINGS.signatureLabel,
      };
      savePdfReportSettingsLocal(localPayload);

      const response = await fetch('/api/pdf-report-settings', {
        method: 'PUT',
        body: form,
      });
      const result = await response.json();

      if (result.success && result.data) {
        const normalized = normalizePdfReportSettings(result.data);
        setSettings(normalized);
        setLogoPreview(normalized.logo || '');
        setSignaturePreview(normalized.signature || '');
        setLogoFile(null);
        setSignatureFile(null);
        savePdfReportSettingsLocal(normalized);
        toast.success('PDF report settings saved');
      } else {
        const detail = result.error || result.message || 'Saved locally; server sync failed';
        toast.error(String(detail));
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Could not sync settings');
    } finally {
      setSaving(false);
    }
  };

  const previewJustify = useMemo(() => {
    if (settings.logoPosition === 'center') return 'justify-center';
    if (settings.logoPosition === 'right') return 'justify-end';
    return 'justify-start';
  }, [settings.logoPosition]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-72">
        <Loader2 className="w-8 h-8 animate-spin text-[#1088dd]" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-xl bg-[#1088dd] text-white">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">PDF Report Settings</h1>
            <p className="text-sm text-gray-500 mt-1">
              Configure logo, signature, tax IDs, FBR & branding for PDF reports
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="xl:col-span-3 space-y-4">
          <SectionCard
            title="Company branding"
            subtitle="Used on PDF headers — separate from company profile"
            icon={Building2}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Company name">
                <input
                  value={settings.companyName}
                  onChange={(e) => update('companyName', e.target.value)}
                  className="input"
                  placeholder="Your company name"
                />
              </Field>
              <Field label="Header subtitle">
                <input
                  value={settings.headerSubtitle}
                  onChange={(e) => update('headerSubtitle', e.target.value)}
                  className="input"
                  placeholder="Optional subtitle"
                />
              </Field>
            </div>
            <Field label="Company address">
              <textarea
                value={settings.companyAddress}
                onChange={(e) => update('companyAddress', e.target.value)}
                className="input min-h-[80px] resize-y"
                placeholder="Address shown on reports"
              />
            </Field>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field label="Telephone number">
                <input
                  value={settings.companyPhone}
                  onChange={(e) => update('companyPhone', e.target.value)}
                  className="input"
                  placeholder="e.g. 042-1234567"
                />
              </Field>
              <Field label="STRN">
                <input
                  value={settings.strn}
                  onChange={(e) => update('strn', e.target.value)}
                  className="input"
                  placeholder="Sales Tax Registration No"
                />
              </Field>
              <Field label="NTN">
                <input
                  value={settings.ntn}
                  onChange={(e) => update('ntn', e.target.value)}
                  className="input"
                  placeholder="National Tax Number"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <UploadBox
                label="Logo"
                preview={logoPreview}
                inputRef={logoInputRef}
                onPick={onPickLogo}
                onClear={clearLogo}
                icon={ImageIcon}
              />
              <SignatureBox
                preview={signaturePreview}
                mode={signatureMode}
                onModeChange={setSignatureMode}
                inputRef={signatureInputRef}
                onPick={onPickSignature}
                onDraw={onDrawSignature}
                onClear={clearSignature}
              />
            </div>
          </SectionCard>

          <SectionCard
            title="Invoice / Report format"
            subtitle="Sales invoices follow the selected format when you print or download PDF"
            icon={LayoutTemplate}
          >
            <div className="space-y-4">
              <Field label="Template">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {LAYOUTS.map((l) => (
                    <button
                      key={l.value}
                      type="button"
                      onClick={() => update('layout', l.value)}
                      className={`text-left rounded-xl border px-3 py-2.5 transition-all ${
                        settings.layout === l.value
                          ? 'border-[#1088dd] bg-[#1088dd]/10 ring-1 ring-[#1088dd]/40'
                          : 'border-gray-200 hover:border-gray-300 bg-white'
                      }`}
                    >
                      <p className="text-sm font-semibold text-gray-900">{l.label}</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {l.value === 'sales_tax'
                          ? 'FBR-style Sales Tax Invoice with supplier / bill-to, HS code & tax columns'
                          : l.value === 'classic'
                            ? 'Standard branded report layout'
                            : l.value === 'modern'
                              ? 'Clean modern report layout'
                              : 'Minimal compact report layout'}
                      </p>
                    </button>
                  ))}
                </div>
              </Field>
              {settings.layout !== 'sales_tax' && (
                <Field label="Logo position">
                  <div className="flex flex-wrap gap-2">
                    {LOGO_POSITIONS.map((p) => (
                      <Chip
                        key={p.value}
                        active={settings.logoPosition === p.value}
                        onClick={() => update('logoPosition', p.value)}
                        label={p.label}
                      />
                    ))}
                  </div>
                </Field>
              )}
            </div>
          </SectionCard>

          <SectionCard
            title="FBR Digital Invoicing"
            subtitle="When enabled, Sales Tax Invoice PDF shows FBR logo + QR with testing number"
            icon={ShieldCheck}
          >
            <Toggle
              label="Enable FBR logo & QR"
              checked={settings.fbrEnabled}
              onChange={(v) => update('fbrEnabled', v)}
            />
            {settings.fbrEnabled && (
              <div className="space-y-3 pt-1">
                <Field label="FBR testing / invoice number">
                  <input
                    value={settings.fbrTestingNumber}
                    onChange={(e) => update('fbrTestingNumber', e.target.value)}
                    className="input font-mono"
                    placeholder="Enter testing FBR invoice number"
                  />
                </Field>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={FBR_LOGO_PATH}
                    alt="FBR Digital Invoicing"
                    className="h-14 object-contain"
                  />
                  <p className="text-xs text-gray-500">
                    This logo is saved in the project and will appear on the invoice footer with QR when FBR is enabled.
                  </p>
                </div>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Content text" icon={FileText}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Footer text">
                <input
                  value={settings.footerText}
                  onChange={(e) => update('footerText', e.target.value)}
                  className="input"
                />
              </Field>
              <Field label="Signature label">
                <input
                  value={settings.signatureLabel}
                  onChange={(e) => update('signatureLabel', e.target.value)}
                  className="input"
                />
              </Field>
            </div>
          </SectionCard>

          <SectionCard title="Display options" icon={ToggleLeft}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Toggle
                label="Show logo"
                checked={settings.showLogo}
                onChange={(v) => update('showLogo', v)}
              />
              <Toggle
                label="Show signature"
                checked={settings.showSignature}
                onChange={(v) => update('showSignature', v)}
              />
              <Toggle
                label="Show company name"
                checked={settings.showCompanyName}
                onChange={(v) => update('showCompanyName', v)}
              />
              <Toggle
                label="Show address"
                checked={settings.showAddress}
                onChange={(v) => update('showAddress', v)}
              />
              <Toggle
                label="Show page numbers"
                checked={settings.showPageNumbers}
                onChange={(v) => update('showPageNumbers', v)}
              />
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-2 space-y-4">
          <SectionCard
            title="Live preview"
            subtitle={
              settings.layout === 'sales_tax'
                ? 'Sales Tax Invoice (print / PDF)'
                : `${settings.layout} layout`
            }
            icon={FileText}
          >
            {settings.layout === 'sales_tax' ? (
              <SalesTaxInvoicePreview
                companyName={settings.companyName || 'M/s Your Company'}
                companyAddress={settings.companyAddress || 'Company address'}
                companyPhone={settings.companyPhone}
                strn={settings.strn}
                ntn={settings.ntn}
                logoPreview={settings.showLogo ? logoPreview : ''}
                signaturePreview={settings.showSignature ? signaturePreview : ''}
                fbrEnabled={settings.fbrEnabled}
                fbrTestingNumber={settings.fbrTestingNumber}
              />
            ) : (
              <div
                className="rounded-xl border border-gray-200 overflow-hidden bg-white shadow-sm"
                style={{ borderTop: `4px solid ${settings.accentColor}` }}
              >
                <div className={`p-4 flex ${previewJustify} items-center gap-3 border-b border-gray-100`}>
                  {settings.showLogo && logoPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoPreview} alt="Logo" className="h-10 object-contain max-w-[120px]" />
                  ) : settings.showLogo ? (
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center text-white text-xs font-bold"
                      style={{ backgroundColor: settings.accentColor }}
                    >
                      LOGO
                    </div>
                  ) : null}
                  <div className={settings.logoPosition === 'center' ? 'text-center' : ''}>
                    {settings.showCompanyName && (
                      <p className="text-sm font-bold text-gray-900">
                        {settings.companyName || 'Company Name'}
                      </p>
                    )}
                    {settings.headerSubtitle && (
                      <p className="text-[11px] text-gray-500">{settings.headerSubtitle}</p>
                    )}
                    {settings.showAddress && settings.companyAddress && (
                      <p className="text-[10px] text-gray-400 mt-0.5 line-clamp-2">
                        {settings.companyAddress}
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <div className="h-3 bg-gray-100 rounded w-2/3" />
                  <div className="h-3 bg-gray-100 rounded w-full" />
                  <div className="h-3 bg-gray-100 rounded w-5/6" />
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <div className="h-8 rounded bg-gray-50 border border-gray-100" />
                    <div className="h-8 rounded bg-gray-50 border border-gray-100" />
                    <div className="h-8 rounded bg-gray-50 border border-gray-100" />
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-gray-100 flex items-end justify-between gap-3">
                  <p className="text-[10px] text-gray-400 flex-1">{settings.footerText}</p>
                  {settings.showSignature && (
                    <div className="text-right">
                      {signaturePreview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={signaturePreview}
                          alt="Signature"
                          className="h-8 object-contain ml-auto mb-1 max-w-[100px]"
                        />
                      ) : (
                        <div className="h-8 w-24 border-b border-gray-300 mb-1 ml-auto" />
                      )}
                      <p className="text-[10px] text-gray-500">{settings.signatureLabel}</p>
                    </div>
                  )}
                </div>
                {settings.showPageNumbers && (
                  <div className="text-center text-[10px] text-gray-400 pb-2">Page 1</div>
                )}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Accent color" icon={Palette}>
            <div className="flex flex-wrap gap-2 mb-3">
              {ACCENT_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => update('accentColor', c)}
                  className={`w-8 h-8 rounded-full border-2 transition-transform ${
                    settings.accentColor === c
                      ? 'border-gray-800 scale-110'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
            <Field label="Custom hex">
              <input
                value={settings.accentColor}
                onChange={(e) => update('accentColor', e.target.value)}
                className="input font-mono"
                placeholder="#014582"
              />
            </Field>
          </SectionCard>
        </div>
      </div>

      <div className="fixed bottom-0 left-64 right-0 z-20 bg-white border-t border-gray-200 px-6 py-3 flex flex-col sm:flex-row sm:items-center gap-3 shadow-[0_-4px_16px_rgba(0,0,0,0.04)]">
        <p className="text-xs text-gray-500 flex-1">
          {syncedFromPrefs
            ? 'PDF branding is stored separately from company profile (local + server)'
            : 'Set branding for PDF exports'}
        </p>
        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1088dd] text-white text-sm font-semibold hover:bg-[#0d6fad] disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>

      <style jsx global>{`
        .input {
          width: 100%;
          border: 1px solid #e5e7eb;
          border-radius: 0.75rem;
          padding: 0.625rem 0.875rem;
          font-size: 0.875rem;
          outline: none;
          background: #f9fafb;
        }
        .input:focus {
          background: #fff;
          border-color: #1088dd;
          box-shadow: 0 0 0 2px rgba(16, 136, 221, 0.15);
        }
      `}</style>
    </div>
  );
}

function SalesTaxInvoicePreview({
  companyName,
  companyAddress,
  companyPhone,
  strn,
  ntn,
  logoPreview,
  signaturePreview,
  fbrEnabled,
  fbrTestingNumber,
}: {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  strn: string;
  ntn: string;
  logoPreview: string;
  signaturePreview: string;
  fbrEnabled: boolean;
  fbrTestingNumber: string;
}) {
  const phone = companyPhone.trim() || '—';
  const strnValue = strn.trim() || '—';
  const ntnValue = ntn.trim() || '—';
  const fbrNo = fbrTestingNumber.trim() || 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';

  return (
    <div className="rounded-xl border border-gray-300 overflow-hidden bg-white shadow-sm text-[10px] text-gray-800">
      <div className="p-3 flex items-start gap-2 border-b border-gray-200">
        {logoPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoPreview} alt="Logo" className="h-12 w-12 object-contain border border-gray-200 rounded" />
        ) : (
          <div className="h-12 w-12 border border-dashed border-gray-300 rounded flex items-center justify-center text-[9px] text-gray-400">
            LOGO
          </div>
        )}
        <div className="min-w-0">
          <p className="font-bold text-[11px] truncate">{companyName}</p>
          <p className="text-gray-500 line-clamp-2">{companyAddress || 'Company address'}</p>
          <p className="text-gray-500">Tel: {phone}</p>
        </div>
      </div>

      <div className="px-3 py-2 text-left border-b border-gray-200">
        <p className="font-bold text-sm tracking-wide">SALES TAX INVOICE</p>
        <p>Date: 15-Oct-26</p>
        <p>Invoice No: 0211</p>
      </div>

      <div className="grid grid-cols-2 border-b border-gray-800">
        <div className="border-r border-gray-800 p-2 space-y-0.5">
          <p className="font-bold">SUPPLIER</p>
          <p>Name: {companyName}</p>
          <p>Address: {companyAddress || '—'}</p>
          <p>Telephone No: {phone}</p>
          <p>STRN: {strnValue}</p>
          <p>NTN: {ntnValue}</p>
        </div>
        <div className="p-2 space-y-0.5">
          <p className="font-bold">BILL TO</p>
          <p>Name: Sample Customer</p>
          <p>Address: Customer address</p>
          <p>Telephone No: —</p>
          <p>STRN: —</p>
          <p>NTN: —</p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[8px]">
          <thead>
            <tr className="bg-gray-50">
              {['#', 'Description', 'HS Code', 'Qty', 'Price', 'Value', 'Rate %', 'Tax Amount', 'Further Tax', 'Invoice Amount'].map(
                (h) => (
                  <th key={h} className="border border-gray-300 px-1 py-1 font-semibold whitespace-nowrap">
                    {h}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-gray-300 px-1 py-1 text-center">1</td>
              <td className="border border-gray-300 px-1 py-1">Sample Product</td>
              <td className="border border-gray-300 px-1 py-1 text-center">—</td>
              <td className="border border-gray-300 px-1 py-1 text-center">1</td>
              <td className="border border-gray-300 px-1 py-1 text-right">10,000.00</td>
              <td className="border border-gray-300 px-1 py-1 text-right">10,000.00</td>
              <td className="border border-gray-300 px-1 py-1 text-center">18%</td>
              <td className="border border-gray-300 px-1 py-1 text-right">1,800.00</td>
              <td className="border border-gray-300 px-1 py-1 text-right">0.00</td>
              <td className="border border-gray-300 px-1 py-1 text-right">11,800.00</td>
            </tr>
            <tr className="font-semibold">
              <td className="border border-gray-300 px-1 py-1 text-right" colSpan={5}>
                Total
              </td>
              <td className="border border-gray-300 px-1 py-1 text-right">10,000.00</td>
              <td className="border border-gray-300 px-1 py-1" />
              <td className="border border-gray-300 px-1 py-1 text-right">1,800.00</td>
              <td className="border border-gray-300 px-1 py-1 text-right">0.00</td>
              <td className="border border-gray-300 px-1 py-1 text-right">11,800.00</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-2 border-t border-gray-800">
        <div className="border-r border-gray-800 p-2 min-h-[56px]">
          <p className="font-bold mb-2">Signature</p>
          {signaturePreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={signaturePreview} alt="Signature" className="h-8 object-contain" />
          ) : (
            <div className="mt-4 border-b border-gray-400 w-2/3" />
          )}
        </div>
        <div className="p-2 min-h-[56px]">
          <p className="font-bold">COMMENTS</p>
        </div>
      </div>

      {fbrEnabled && (
        <div className="px-3 py-3 text-center space-y-1 border-t border-gray-200">
          <p className="break-all">FBR Invoice Number {fbrNo}</p>
          <div className="flex items-center justify-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={FBR_LOGO_PATH}
              alt="FBR"
              className="h-12 object-contain"
            />
            <div className="w-10 h-10 border border-gray-400 bg-[linear-gradient(45deg,#111_25%,transparent_25%,transparent_50%,#111_50%,#111_75%,transparent_75%,transparent)] bg-[length:4px_4px]" />
          </div>
        </div>
      )}
      <div className="px-3 pb-2 text-right text-gray-500">Generated: 15-Oct-2026 16:54</div>
    </div>
  );
}

function SectionCard({
  title,
  subtitle,
  icon: Icon,
  children,
}: {
  title: string;
  subtitle?: string;
  icon: typeof FileText;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-blue-50 text-[#1088dd]">
          <Icon className="w-4 h-4" />
        </div>
        <div>
          <h2 className="font-bold text-gray-800 text-sm">{title}</h2>
          {subtitle && <p className="text-xs text-gray-400">{subtitle}</p>}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-gray-600">{label}</span>
      {children}
    </label>
  );
}

function Chip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${
        active
          ? 'bg-[#1088dd] text-white shadow-sm'
          : 'bg-gray-50 text-gray-600 border border-gray-200 hover:bg-gray-100'
      }`}
    >
      {label}
    </button>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 text-left"
    >
      <span className="text-sm text-gray-700 font-medium">{label}</span>
      <span
        className={`relative w-10 h-6 rounded-full transition-colors ${
          checked ? 'bg-[#1088dd]' : 'bg-gray-200'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4' : ''
          }`}
        />
      </span>
    </button>
  );
}

function UploadBox({
  label,
  preview,
  inputRef,
  onPick,
  onClear,
  icon: Icon,
}: {
  label: string;
  preview: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onPick: (file: File | null) => void;
  onClear: () => void;
  icon: typeof ImageIcon;
}) {
  return (
    <div className="rounded-xl border border-dashed border-gray-200 p-3 bg-gray-50">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-gray-600">{label}</span>
        {preview && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs text-red-500 inline-flex items-center gap-1 hover:underline"
          >
            <Trash2 className="w-3 h-3" /> Clear
          </button>
        )}
      </div>
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt={label} className="h-20 object-contain mx-auto mb-2" />
      ) : (
        <div className="h-20 flex flex-col items-center justify-center text-gray-400 mb-2">
          <Icon className="w-6 h-6 mb-1" />
          <span className="text-[11px]">No image</span>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => onPick(e.target.files?.[0] || null)}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-100"
      >
        <Upload className="w-4 h-4" /> Upload
      </button>
    </div>
  );
}

function SignatureBox({
  preview,
  mode,
  onModeChange,
  inputRef,
  onPick,
  onDraw,
  onClear,
}: {
  preview: string;
  mode: 'upload' | 'draw';
  onModeChange: (mode: 'upload' | 'draw') => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onPick: (file: File | null) => void;
  onDraw: (dataUrl: string) => void;
  onClear: () => void;
}) {
  return (
    <div className="rounded-xl border border-dashed border-gray-200 p-3 bg-gray-50">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-gray-600">Signature</span>
        {preview && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs text-red-500 inline-flex items-center gap-1 hover:underline"
          >
            <Trash2 className="w-3 h-3" /> Clear
          </button>
        )}
      </div>

      <div className="flex gap-1 mb-2">
        <button
          type="button"
          onClick={() => onModeChange('upload')}
          className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-medium ${
            mode === 'upload'
              ? 'bg-[#1088dd] text-white'
              : 'bg-white border border-gray-200 text-gray-600'
          }`}
        >
          Upload
        </button>
        <button
          type="button"
          onClick={() => onModeChange('draw')}
          className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-medium ${
            mode === 'draw'
              ? 'bg-[#1088dd] text-white'
              : 'bg-white border border-gray-200 text-gray-600'
          }`}
        >
          Draw
        </button>
      </div>

      {mode === 'upload' ? (
        <>
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Signature" className="h-20 object-contain mx-auto mb-2" />
          ) : (
            <div className="h-20 flex flex-col items-center justify-center text-gray-400 mb-2">
              <PenLine className="w-6 h-6 mb-1" />
              <span className="text-[11px]">No signature</span>
            </div>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onPick(e.target.files?.[0] || null)}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            <Upload className="w-4 h-4" /> Upload
          </button>
        </>
      ) : (
        <SignaturePad onSave={onDraw} />
      )}
    </div>
  );
}

function SignaturePad({ onSave }: { onSave: (dataUrl: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#111827';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }, []);

  const pointFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    drawing.current = true;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = pointFromEvent(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = pointFromEvent(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasInk(true);
  };

  const onPointerUp = () => {
    drawing.current = false;
  };

  const clearPad = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    setHasInk(false);
  };

  const useSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk) {
      toast.error('Draw a signature first');
      return;
    }
    onSave(canvas.toDataURL('image/png'));
    toast.success('Signature applied');
  };

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        className="w-full h-28 rounded-lg border border-gray-200 bg-white touch-none cursor-crosshair"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={clearPad}
          className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-100"
        >
          <Eraser className="w-3.5 h-3.5" /> Clear pad
        </button>
        <button
          type="button"
          onClick={useSignature}
          className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#1088dd] text-white text-xs font-medium hover:bg-[#0d6fad]"
        >
          <PenLine className="w-3.5 h-3.5" /> Use signature
        </button>
      </div>
    </div>
  );
}

export { PdfReportSettingsPage };
