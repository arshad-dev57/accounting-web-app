'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Landmark,
  Loader2,
  PenLine,
  Save,
  Upload,
  Trash2,
  FileText,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
  DEFAULT_QUOTATION_SETTINGS,
  loadQuotationSettingsLocal,
  normalizeQuotationSettings,
  saveQuotationSettingsLocal,
  type QuotationSettings,
} from '../../../lib/quotation-settings';

export default function QuotationDesignSettingsPage() {
  const [settings, setSettings] = useState<QuotationSettings>({
    ...DEFAULT_QUOTATION_SETTINGS,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bootstrap = async () => {
    try {
      setLoading(true);
      const local = loadQuotationSettingsLocal();
      if (local) {
        setSettings(local);
        setLogoPreview(local.logo || '');
      }
      await refreshFromApi();
    } finally {
      setLoading(false);
    }
  };

  const refreshFromApi = async () => {
    try {
      const response = await fetch('/api/quotation-settings');
      const result = await response.json();
      if (!result.success || !result.data) return;
      const data = normalizeQuotationSettings(result.data);
      const hasSaved =
        !!data.id ||
        !!data.companyName ||
        !!data.bankName ||
        !!data.gstNumber ||
        !!data.logo;
      if (hasSaved || data.id) {
        setSettings(data);
        setLogoPreview(data.logo || '');
        saveQuotationSettingsLocal(data);
      }
    } catch (e) {
      console.error('Quotation settings API load error:', e);
    }
  };

  const update = <K extends keyof QuotationSettings>(
    key: K,
    value: QuotationSettings[K]
  ) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const onPickLogo = (file: File | null) => {
    if (!file) return;
    setLogoFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      setLogoPreview(dataUrl);
      update('logo', dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const clearLogo = () => {
    setLogoFile(null);
    setLogoPreview('');
    update('logo', '');
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      let logoValue = settings.logo || '';
      if (logoFile) {
        logoValue = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read logo'));
          reader.readAsDataURL(logoFile);
        });
      }

      const payload: QuotationSettings = {
        ...settings,
        companyName: settings.companyName.trim(),
        companyAddress: settings.companyAddress.trim(),
        phonePrimary: settings.phonePrimary.trim(),
        phoneSecondary: settings.phoneSecondary.trim(),
        phoneTertiary: settings.phoneTertiary.trim(),
        faxNumber: settings.faxNumber.trim(),
        emailPrimary: settings.emailPrimary.trim(),
        emailSecondary: settings.emailSecondary.trim(),
        website: settings.website.trim(),
        logo: logoValue,
        bankName: settings.bankName.trim(),
        accountTitle: settings.accountTitle.trim(),
        accountNumber: settings.accountNumber.trim(),
        gstNumber: settings.gstNumber.trim(),
        ntnNumber: settings.ntnNumber.trim(),
        gstNote:
          settings.gstNote.trim() || DEFAULT_QUOTATION_SETTINGS.gstNote,
        openingTextDefault:
          settings.openingTextDefault.trim() ||
          DEFAULT_QUOTATION_SETTINGS.openingTextDefault,
        validityDefault:
          settings.validityDefault.trim() ||
          DEFAULT_QUOTATION_SETTINGS.validityDefault,
        deliveryDefault:
          settings.deliveryDefault.trim() ||
          DEFAULT_QUOTATION_SETTINGS.deliveryDefault,
        advanceDefault:
          settings.advanceDefault.trim() ||
          DEFAULT_QUOTATION_SETTINGS.advanceDefault,
        exclusionsDefault:
          settings.exclusionsDefault.trim() ||
          DEFAULT_QUOTATION_SETTINGS.exclusionsDefault,
        warrantyDefault:
          settings.warrantyDefault.trim() ||
          DEFAULT_QUOTATION_SETTINGS.warrantyDefault,
        closingFor: settings.closingFor.trim(),
        signatoryName: settings.signatoryName.trim(),
        signatoryTitle: settings.signatoryTitle.trim(),
        signatoryCell: settings.signatoryCell.trim(),
      };

      saveQuotationSettingsLocal(payload);

      const response = await fetch('/api/quotation-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (result.success && result.data) {
        const normalized = normalizeQuotationSettings(result.data);
        setSettings(normalized);
        setLogoPreview(normalized.logo || '');
        setLogoFile(null);
        saveQuotationSettingsLocal(normalized);
        toast.success('Quotation design settings saved');
      } else {
        toast.error(
          String(result.error || result.message || 'Saved locally; server sync failed')
        );
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || 'Failed to save quotation settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh] text-gray-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[#014582]" />
        Loading quotation design…
      </div>
    );
  }

  const field = (
    label: string,
    key: keyof QuotationSettings,
    opts?: { textarea?: boolean; rows?: number; placeholder?: string }
  ) => (
    <div>
      <label className="text-xs font-bold text-gray-600 uppercase mb-1 block">
        {label}
      </label>
      {opts?.textarea ? (
        <textarea
          rows={opts.rows || 3}
          value={String(settings[key] || '')}
          placeholder={opts.placeholder}
          onChange={(e) => update(key, e.target.value as any)}
          className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#014582]"
        />
      ) : (
        <input
          type="text"
          value={String(settings[key] || '')}
          placeholder={opts?.placeholder}
          onChange={(e) => update(key, e.target.value as any)}
          className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#014582]"
        />
      )}
    </div>
  );

  return (
    <div className="space-y-6 pb-24">
      <div>
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <FileText className="w-6 h-6 text-[#014582]" />
          Quotation Design
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          One-time letterhead, bank / GST / NTN, and closing signature used when printing
          sales quotations. Per-quote fields (FAO, subject, validity, exclusions, etc.)
          are entered on each quotation.
        </p>
      </div>

      <section className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#014582] font-bold">
          <Building2 className="w-5 h-5" /> Letterhead
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {field('Company Name', 'companyName', {
            placeholder: 'SASA METAL INDUSTRIES',
          })}
          {field('Website', 'website', { placeholder: 'www.example.com' })}
        </div>
        {field('Company Address', 'companyAddress', {
          textarea: true,
          rows: 2,
          placeholder: 'Plot No…, Industrial Area, City',
        })}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {field('Phone T1', 'phonePrimary', { placeholder: '+92 021-…' })}
          {field('Phone T2', 'phoneSecondary', { placeholder: '+92 021-…' })}
          {field('Phone T3', 'phoneTertiary', { placeholder: '+92 0333-…' })}
          {field('Fax (F)', 'faxNumber', { placeholder: '+92 021-…' })}
          {field('Email Primary', 'emailPrimary', { placeholder: 'info@…' })}
          {field('Email Secondary', 'emailSecondary', { placeholder: 'sales@…' })}
        </div>

        <div>
          <label className="text-xs font-bold text-gray-600 uppercase mb-2 block">
            Company Logo
          </label>
          <div className="flex items-center gap-4">
            <div className="w-24 h-24 rounded-xl border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center overflow-hidden">
              {logoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoPreview} alt="Logo" className="max-w-full max-h-full object-contain" />
              ) : (
                <Upload className="w-6 h-6 text-gray-300" />
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="px-3 py-2 text-sm font-semibold border border-gray-200 rounded-xl hover:bg-gray-50"
              >
                Upload
              </button>
              {logoPreview && (
                <button
                  type="button"
                  onClick={clearLogo}
                  className="px-3 py-2 text-sm font-semibold text-red-600 border border-red-100 rounded-xl hover:bg-red-50 flex items-center gap-1"
                >
                  <Trash2 className="w-4 h-4" /> Clear
                </button>
              )}
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onPickLogo(e.target.files?.[0] || null)}
            />
          </div>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#014582] font-bold">
          <Landmark className="w-5 h-5" /> Bank & Tax (print footer)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {field('Bank', 'bankName')}
          {field('A/C Title', 'accountTitle')}
          {field('A/C Number', 'accountNumber')}
          {field('GST #', 'gstNumber')}
          {field('NTN #', 'ntnNumber')}
          {field('GST Note (under total)', 'gstNote')}
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#014582] font-bold">
          <PenLine className="w-5 h-5" /> Term Defaults & Closing
        </div>
        <p className="text-xs text-gray-500">
          These print on every quotation unless you override them on the quotation form.
        </p>
        {field('Default Opening Text', 'openingTextDefault', {
          textarea: true,
          rows: 2,
        })}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {field('Default Validity', 'validityDefault', {
            placeholder: '07 Days',
          })}
          {field('Default Delivery', 'deliveryDefault', {
            placeholder: '01 Week (Ex. Works)',
          })}
          {field('Default Advance', 'advanceDefault', {
            placeholder: '80% Advance & 20% Before Delivery',
          })}
          {field('Default Exclusions', 'exclusionsDefault', {
            placeholder: 'All Civil, Electrical & Plumbing works',
          })}
        </div>
        {field('Default Warrantee Text', 'warrantyDefault', {
          textarea: true,
          rows: 3,
        })}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {field('Closing For (e.g. For Company Name)', 'closingFor')}
          {field('Signatory Name', 'signatoryName')}
          {field('Signatory Title', 'signatoryTitle', {
            placeholder: 'R & D Engr.',
          })}
          {field('Signatory Cell', 'signatoryCell')}
        </div>
      </section>

      <div className="fixed bottom-0 left-0 right-0 md:left-64 bg-white border-t border-gray-200 px-6 py-4 flex justify-end z-20">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-2.5 bg-[#014582] text-white rounded-xl font-bold text-sm hover:bg-[#01366a] disabled:opacity-50 flex items-center gap-2 shadow-lg shadow-[#014582]/20"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          Save Quotation Design
        </button>
      </div>
    </div>
  );
}

export { QuotationDesignSettingsPage };
